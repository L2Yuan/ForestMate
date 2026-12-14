package cn.forestmate;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import static cn.forestmate.Inputs.*;

@Service
class Accounts {
    final JdbcTemplate db;
    private final BCryptPasswordEncoder encoder=new BCryptPasswordEncoder(12);
    private final SecureRandom random=new SecureRandom();
    Accounts(JdbcTemplate db){ this.db=db; }

    private String digest(String raw){
        try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8)));}
        catch(java.security.NoSuchAlgorithmException ex){throw new IllegalStateException(ex);}
    }
    String key(HttpServletRequest req){
        Cookie[] cookies=req.getCookies();
        if(cookies!=null) for(Cookie c:cookies) if(c.getName().equals("fm_session"))return digest(c.getValue());
        return "";
    }
    UUID require(HttpServletRequest req){
        return db.query("select owner from fm_login where token_hash=? and expires_at>now()",
            (rs,n)->rs.getObject(1,UUID.class),key(req)).stream().findFirst()
            .orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED,"请登录账号。"));
    }
    private String account(Map<String,Object> b){
        if (!(b.get("account") instanceof String name) || name.isEmpty()) throw bad("请输入账号。");
        if (!name.matches("[A-Za-z0-9_]+")) throw bad("账号只能包含英文字母、数字或下划线。");
        if (name.length() < 4) throw bad("账号至少需要 4 位。");
        if (name.length() > 32) throw bad("账号最多允许 32 位。");
        return name.toLowerCase(Locale.ROOT);
    }
    private String registrationPassword(Map<String,Object> b) {
        if (!(b.get("password") instanceof String value) || value.isEmpty()) throw bad("请输入密码。");
        if (!value.matches("[A-Za-z0-9_]+")) throw bad("密码只能包含英文字母、数字或下划线。");
        if (value.length() < 8) throw bad("密码至少需要 8 个字符。");
        if (value.length() > 32) throw bad("密码最多允许 32 个字符。");
        return value;
    }

    // Accounts registered before the change may have longer or non-ASCII passwords.
    private String loginPassword(Map<String,Object> b){
        if(!(b.get("password") instanceof String s)||s.length()<8||s.length()>64||s.getBytes(StandardCharsets.UTF_8).length>72)
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"账号或密码错误。");
        return s;
    }
    void register(Map<String,Object>b){
        String name=account(b),hash=encoder.encode(registrationPassword(b));
        String nickname=name.substring(0,Math.min(name.length(),24));
        try{db.update("insert into fm_account values (?,?,?,?)",UUID.randomUUID(),name,nickname,hash);}
        catch(DuplicateKeyException ex){throw conflict("账号已被注册，请换一个账号或直接登录。");}
    }
    void login(Map<String,Object>b,HttpServletRequest req,HttpServletResponse res){
        String name=account(b),pass=loginPassword(b);
        long attempts=db.queryForObject("select count(*) from fm_login_failure where account=? and remote=? and failed_at>now()-interval '5 minutes'",Long.class,name,req.getRemoteAddr());
        if(attempts>=5) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"尝试次数过多，请五分钟后再试。");
        var users=db.queryForList("select id,password_hash from fm_account where account=?",name);
        if(users.isEmpty()||!encoder.matches(pass,(String)users.getFirst().get("password_hash"))){
            db.update("insert into fm_login_failure(account,remote) values (?,?)",name,req.getRemoteAddr());
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"账号或密码错误。");
        }
        byte[] bytes=new byte[32];random.nextBytes(bytes);
        String raw=HexFormat.of().formatHex(bytes);
        db.update("insert into fm_login values (?,?,now()+interval '7 days')",digest(raw),users.getFirst().get("id"));
        cookie(raw,604800,req,res);
    }
    void logout(HttpServletRequest req,HttpServletResponse res){
        db.update("delete from fm_login where token_hash=?",key(req));
        cookie("",0,req,res);
    }
    private void cookie(String value,int seconds,HttpServletRequest req,HttpServletResponse res){
        res.addHeader(HttpHeaders.SET_COOKIE,ResponseCookie.from("fm_session",value).path("/").httpOnly(true)
            .sameSite("Strict").secure(req.isSecure()).maxAge(seconds).build().toString());
    }
}
