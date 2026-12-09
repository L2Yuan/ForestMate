package cn.forestmate;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class ForestMate {
    public static void main(String[] args) { SpringApplication.run(ForestMate.class, args); }
}
