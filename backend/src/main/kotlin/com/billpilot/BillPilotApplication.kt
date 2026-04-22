package com.billpilot

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication
import org.springframework.scheduling.annotation.EnableScheduling

@SpringBootApplication
@EnableScheduling
class BillPilotApplication

fun main(args: Array<String>) {
    runApplication<BillPilotApplication>(*args)
}
