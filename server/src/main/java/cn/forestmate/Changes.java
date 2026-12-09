package cn.forestmate;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.server.*;
import org.springframework.web.socket.*;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;
import org.springframework.transaction.support.*;

@Configuration
@EnableWebSocket
class Changes extends TextWebSocketHandler implements WebSocketConfigurer {
    final Accounts accounts;final JdbcTemplate db;
    final Map<WebSocketSession,UUID> peers=new ConcurrentHashMap<>();
    Changes(Accounts accounts,JdbcTemplate db){this.accounts=accounts;this.db=db;}
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry){
        registry.addHandler(this,"/ws/forest").addInterceptors(new HandshakeInterceptor(){
            public boolean beforeHandshake(ServerHttpRequest req,ServerHttpResponse res,WebSocketHandler h,Map<String,Object>a){
                if(!(req instanceof ServletServerHttpRequest servlet))return false;
                try{a.put("owner",accounts.require(servlet.getServletRequest()));return true;}
                catch(org.springframework.web.server.ResponseStatusException e){return false;}
            }
            public void afterHandshake(ServerHttpRequest req,ServerHttpResponse res,WebSocketHandler h,Exception error){}
        });
    }
    public void afterConnectionEstablished(WebSocketSession s){peers.put(s,(UUID)s.getAttributes().get("owner"));}
    public void afterConnectionClosed(WebSocketSession s,CloseStatus status){peers.remove(s);}
    // Send invalidations only. Snapshots are always loaded over an authenticated HTTP request.
    void afterCommit(UUID user,UUID room){
        Set<UUID> recipients=new HashSet<>();recipients.add(user);
        if(room!=null)recipients.addAll(db.queryForList("select member from fm_member where room=? and active",UUID.class,room));
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization(){
            public void afterCommit(){
                for(var e:peers.entrySet())if(recipients.contains(e.getValue())){
                    var conn=e.getKey();try{synchronized(conn){if(conn.isOpen())conn.sendMessage(new TextMessage("refresh"));}}
                    catch(Exception ignored){peers.remove(conn);}
                }
            }
        });
    }
}
