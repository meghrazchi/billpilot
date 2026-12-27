package com.billpilot.shared.exception

import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.dao.ConcurrencyFailureException
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.http.converter.HttpMessageNotReadableException
import org.springframework.util.unit.DataSize
import org.springframework.validation.FieldError
import org.springframework.web.bind.MethodArgumentNotValidException
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.multipart.MaxUploadSizeExceededException
import org.springframework.web.server.ResponseStatusException

data class ApiErrorResponse(
    val status: Int,
    val error: String,
    val message: String,
    val fields: Map<String, String> = emptyMap()
)

@RestControllerAdvice
class ApiExceptionHandler(
    @Value("\${spring.servlet.multipart.max-file-size}") private val maxFileSize: DataSize
) {
    private val logger = LoggerFactory.getLogger(ApiExceptionHandler::class.java)

    @ExceptionHandler(MethodArgumentNotValidException::class)
    fun validationError(exception: MethodArgumentNotValidException): ResponseEntity<ApiErrorResponse> {
        val fields = exception.bindingResult.fieldErrors.associate { error: FieldError ->
            error.field to (error.defaultMessage ?: "Invalid value")
        }

        return ResponseEntity
            .status(HttpStatus.BAD_REQUEST)
            .body(
                ApiErrorResponse(
                    status = HttpStatus.BAD_REQUEST.value(),
                    error = HttpStatus.BAD_REQUEST.reasonPhrase,
                    message = "Validation failed",
                    fields = fields
                )
            )
    }

    @ExceptionHandler(HttpMessageNotReadableException::class)
    fun unreadableMessage(exception: HttpMessageNotReadableException): ResponseEntity<ApiErrorResponse> =
        ResponseEntity
            .status(HttpStatus.BAD_REQUEST)
            .body(
                ApiErrorResponse(
                    status = HttpStatus.BAD_REQUEST.value(),
                    error = HttpStatus.BAD_REQUEST.reasonPhrase,
                    message = "The request body is invalid"
                )
            )

    @ExceptionHandler(ResponseStatusException::class)
    fun responseStatus(exception: ResponseStatusException): ResponseEntity<ApiErrorResponse> {
        val status = HttpStatus.valueOf(exception.statusCode.value())
        return ResponseEntity
            .status(status)
            .body(
                ApiErrorResponse(
                    status = status.value(),
                    error = status.reasonPhrase,
                    message = exception.reason ?: status.reasonPhrase
                )
            )
    }

    /** Database messages name tables and values, so they are logged and never returned. */
    @ExceptionHandler(DataIntegrityViolationException::class)
    fun dataIntegrity(exception: DataIntegrityViolationException): ResponseEntity<ApiErrorResponse> {
        logger.warn("Database constraint violation", exception)
        return error(HttpStatus.CONFLICT, "This change conflicts with existing data")
    }

    @ExceptionHandler(ConcurrencyFailureException::class)
    fun concurrentChange(exception: ConcurrencyFailureException): ResponseEntity<ApiErrorResponse> {
        logger.info("Concurrent change rejected: {}", exception.message)
        return error(HttpStatus.CONFLICT, "Someone else changed this at the same time. Please try again.")
    }

    @ExceptionHandler(MaxUploadSizeExceededException::class)
    fun uploadTooLarge(exception: MaxUploadSizeExceededException): ResponseEntity<ApiErrorResponse> =
        error(HttpStatus.PAYLOAD_TOO_LARGE, "The file is too large. The limit is ${maxFileSize.toMegabytes()} MB.")

    private fun error(status: HttpStatus, message: String): ResponseEntity<ApiErrorResponse> =
        ResponseEntity
            .status(status)
            .body(ApiErrorResponse(status = status.value(), error = status.reasonPhrase, message = message))
}
