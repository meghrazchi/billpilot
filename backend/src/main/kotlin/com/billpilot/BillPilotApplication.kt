package com.billpilot

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication

@SpringBootApplication
class BillPilotApplication

fun main(args: Array<String>) {
    runApplication<BillPilotApplication>(*args)
}
