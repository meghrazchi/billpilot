package com.billpilot.shared.security

import jakarta.servlet.http.HttpServletRequest
import org.springframework.boot.web.servlet.error.ErrorController
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

data class ErrorResponse(
    val status: Int,
    val error: String,
    val message: String?
)

@RestController
class SecurityErrorController : ErrorController {
    @RequestMapping("/error")
    fun error(request: HttpServletRequest): ErrorResponse {
        val status = request.getAttribute("jakarta.servlet.error.status_code") as? Int
            ?: HttpStatus.INTERNAL_SERVER_ERROR.value()
        val message = request.getAttribute("jakarta.servlet.error.message") as? String

        return ErrorResponse(
            status = status,
            error = HttpStatus.valueOf(status).reasonPhrase,
            message = message?.takeIf { it.isNotBlank() && status < 500 }
        )
    }
}
