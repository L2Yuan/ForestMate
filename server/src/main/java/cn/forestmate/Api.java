package cn.forestmate;

import java.util.*;
import jakarta.servlet.http.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
class Api {
    private final Accounts accounts;
    private final Personal personal;
    Api(Accounts accounts,Personal personal){this.accounts=accounts;this.personal=personal;}

    @GetMapping("/health") Object health(){return Map.of("app","ForestMate");}

    @GetMapping("/state") Object state(HttpServletRequest req,HttpServletResponse res){
        res.setHeader("Cache-Control","no-store");
        return personal.state(accounts.require(req));
    }

    @PostMapping(value="/{action}", consumes="application/json")
    Object post(@PathVariable String action,@RequestBody Map<String,Object> body,
                @RequestHeader("X-ForestMate") String client,HttpServletRequest req,HttpServletResponse res){
        res.setHeader("Cache-Control","no-store");
        // A browser cannot send this header cross-origin without an allowed preflight.
        if(!client.equals("web")||"cross-site".equals(req.getHeader("Sec-Fetch-Site")))throw Inputs.bad("请在森伴页面操作。");
        return switch(action){
            case "register" -> {accounts.register(body);yield Map.of("ok",true);}
            case "login" -> {accounts.login(body,req,res);yield Map.of("ok",true);}
            case "logout" -> {accounts.logout(req,res);yield Map.of("ok",true);}
            default -> {
                UUID owner=accounts.require(req);
                if(!owner.toString().equals(body.get("owner")))throw Inputs.conflict("账号已切换，请刷新页面。");
                yield personal.act(owner,action,body);
            }
        };
    }
    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<?> error(ResponseStatusException ex){
        return ResponseEntity.status(ex.getStatusCode()).body(Map.of("message",Objects.requireNonNullElse(ex.getReason(),"操作失败。")));
    }
}
