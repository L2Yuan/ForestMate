package cn.forestmate;

import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

final class Inputs {
    static ResponseStatusException bad(String msg) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,msg); }
    static ResponseStatusException conflict(String msg) { return new ResponseStatusException(HttpStatus.CONFLICT,msg); }
    static UUID id(Map<String,Object> body,String key) {
        try { return UUID.fromString((String)body.get(key)); }
        catch(RuntimeException e){ throw bad("无效的记录编号。"); }
    }
    static String text(Map<String,Object> body,String key,int min,int max) {
        if (!(body.get(key) instanceof String s)) throw bad("请填写完整的信息。");
        s=s.strip();
        if(s.length()<min || s.length()>max) throw bad("输入内容为空或超出长度限制。");
        return s;
    }
    static int number(Map<String,Object> body,String key) {
        if(!(body.get(key) instanceof Integer n)) throw bad("数值格式不正确。");
        return n;
    }
}
