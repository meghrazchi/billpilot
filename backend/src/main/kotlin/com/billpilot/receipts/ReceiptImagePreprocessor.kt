package com.billpilot.receipts

import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import org.springframework.web.server.ResponseStatusException
import java.awt.image.BufferedImage
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.nio.file.Files
import javax.imageio.ImageIO
import kotlin.io.path.deleteIfExists
import kotlin.io.path.readBytes
import kotlin.io.path.writeBytes

data class PreparedReceiptImage(
    val bytes: ByteArray,
    val contentType: String,
    val convertedFromHeic: Boolean
)

data class PreparedStoredAttachment(
    val bytes: ByteArray,
    val contentType: String,
    val originalFilename: String
)

@Component
class ReceiptImagePreprocessor {
    private val logger = LoggerFactory.getLogger(ReceiptImagePreprocessor::class.java)
    private val heicContentTypes = setOf("image/heic", "image/heif")

    private data class ConvertedVariant(
        val bytes: ByteArray,
        val contentType: String,
        val strategy: String
    )

    fun normalizeForVision(fileBytes: ByteArray, contentType: String): PreparedReceiptImage {
        val normalizedContentType = contentType.substringBefore(';').trim().lowercase()
        if (normalizedContentType in SUPPORTED_CONTENT_TYPES) {
            return PreparedReceiptImage(fileBytes, normalizedContentType, convertedFromHeic = false)
        }

        val likelyHeic = normalizedContentType in heicContentTypes || looksLikeHeic(fileBytes)
        if (!likelyHeic) {
            return PreparedReceiptImage(fileBytes, normalizedContentType, convertedFromHeic = false)
        }

        val converted = convertHeicToDisplayableImage(fileBytes)
        return PreparedReceiptImage(converted.bytes, converted.contentType, convertedFromHeic = true)
    }

    /** Identifies the image by its content. The name and type sent by the browser are not trusted. */
    fun normalizeForStorage(fileBytes: ByteArray, originalFilename: String): PreparedStoredAttachment {
        val detected = detectImageType(fileBytes)
        if (detected != null) {
            return PreparedStoredAttachment(fileBytes, detected, originalFilename)
        }
        if (!looksLikeHeic(fileBytes)) {
            throw ResponseStatusException(
                HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                "Upload a photo in JPEG, PNG, GIF, WebP or HEIC format"
            )
        }

        val prepared = convertHeicToDisplayableImage(fileBytes)
        val jpegBytes = if (prepared.contentType == "image/jpeg") {
            prepared.bytes
        } else {
            reencodeToJpeg(prepared.bytes)
        }
        val convertedName = renameWithConvertedExtension(originalFilename, "image/jpeg")
        return PreparedStoredAttachment(jpegBytes, "image/jpeg", convertedName)
    }

    fun isVisionSupportedImage(contentType: String): Boolean {
        val normalizedContentType = contentType.substringBefore(';').trim().lowercase()
        return normalizedContentType in SUPPORTED_CONTENT_TYPES
    }

    private fun renameWithConvertedExtension(name: String, contentType: String): String {
        val extension = if (contentType == "image/png") "png" else "jpg"
        val dot = name.lastIndexOf('.')
        return if (dot > 0) {
            "${name.substring(0, dot)}.$extension"
        } else {
            "$name.$extension"
        }
    }

    private fun detectImageType(bytes: ByteArray): String? {
        val header = String(bytes, 0, minOf(bytes.size, 12), Charsets.ISO_8859_1)
        return when {
            header.startsWith("\u0089PNG\r\n\u001A\n") -> "image/png"
            header.startsWith("\u00FF\u00D8\u00FF") -> "image/jpeg"
            header.startsWith("GIF87a") || header.startsWith("GIF89a") -> "image/gif"
            header.startsWith("RIFF") && header.startsWith("WEBP", 8) -> "image/webp"
            else -> null
        }
    }

    private fun looksLikeHeic(bytes: ByteArray): Boolean {
        if (bytes.size < 12) return false
        val marker = String(bytes.copyOfRange(4, 8), Charsets.US_ASCII)
        if (marker != "ftyp") return false
        val brand = String(bytes.copyOfRange(8, 12), Charsets.US_ASCII).lowercase()
        return brand in setOf("heic", "heix", "hevc", "hevx", "heif", "mif1", "msf1")
    }

    private fun convertHeicToDisplayableImage(inputBytes: ByteArray): ConvertedVariant {
        val inputPath = Files.createTempFile("receipt-heic-", ".heic")
        try {
            inputPath.writeBytes(inputBytes)
            val input = inputPath.toString()
            // Lazy, so later converters only run when the earlier ones are missing or fail.
            val usable = sequenceOf(
                { convertWithSips(input, "jpeg", ".jpg", "image/jpeg") },
                { convertWithHeifConvert(input) },
                { convertWithFfmpeg(input, ".png", "image/png", tonemap = false) },
                { convertWithFfmpeg(input, ".png", "image/png", tonemap = true) }
            )
                .mapNotNull { convert -> convert() }
                .firstOrNull { !isLikelyBlackImage(it.bytes) }
            if (usable != null) {
                logger.info("HEIC conversion selected strategy={} contentType={}", usable.strategy, usable.contentType)
                return usable
            }
            logger.warn("No HEIC converter produced a usable image")

            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "This HEIC photo could not be converted. Please upload it as a JPEG."
            )
        } finally {
            inputPath.deleteIfExists()
        }
    }

    private fun convertWithSips(inputPath: String, format: String, suffix: String, contentType: String): ConvertedVariant? {
        val outputPath = Files.createTempFile("receipt-heic-sips-", suffix)
        return try {
            if (runCommand(listOf("sips", "-s", "format", format, inputPath, "--out", outputPath.toString()))) {
                ConvertedVariant(outputPath.readBytes(), contentType, "sips:$format")
            } else {
                null
            }
        } finally {
            outputPath.deleteIfExists()
        }
    }

    private fun convertWithHeifConvert(inputPath: String): ConvertedVariant? {
        val outputPath = Files.createTempFile("receipt-heic-libheif-", ".jpg")
        return try {
            if (runCommand(listOf("heif-convert", "-q", "92", inputPath, outputPath.toString()))) {
                ConvertedVariant(outputPath.readBytes(), "image/jpeg", "libheif")
            } else {
                null
            }
        } finally {
            outputPath.deleteIfExists()
        }
    }

    private fun reencodeToJpeg(imageBytes: ByteArray): ByteArray {
        val image = ByteArrayInputStream(imageBytes).use { input -> ImageIO.read(input) }
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Could not re-encode converted image to JPEG")
        val output = ByteArrayOutputStream()
        val written = ImageIO.write(image, "jpeg", output)
        if (!written) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Could not encode converted image as JPEG")
        }
        return output.toByteArray()
    }

    private fun convertWithFfmpeg(inputPath: String, suffix: String, contentType: String, tonemap: Boolean): ConvertedVariant? {
        val outputPath = Files.createTempFile("receipt-heic-ffmpeg-", suffix)
        val command = if (tonemap) {
            listOf(
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", inputPath,
                "-vf", "zscale=t=linear,tonemap=hable,zscale=t=bt709:m=bt709:r=pc,format=rgb24",
                "-frames:v", "1",
                outputPath.toString()
            )
        } else {
            listOf(
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", inputPath,
                "-frames:v", "1",
                outputPath.toString()
            )
        }

        return try {
            if (runCommand(command)) {
                ConvertedVariant(outputPath.readBytes(), contentType, "ffmpeg:${if (tonemap) "tonemap" else "default"}")
            } else {
                null
            }
        } finally {
            outputPath.deleteIfExists()
        }
    }

    private fun isLikelyBlackImage(bytes: ByteArray): Boolean {
        return try {
            val image = ByteArrayInputStream(bytes).use { input -> ImageIO.read(input) } ?: return true
            evaluateDarkness(image)
        } catch (_: Exception) {
            true
        }
    }

    private fun evaluateDarkness(image: BufferedImage): Boolean {
        val width = image.width
        val height = image.height
        if (width <= 0 || height <= 0) return true

        val sampleBudget = 8000
        val stepX = maxOf(1, width / 100)
        val stepY = maxOf(1, height / 100)

        var samples = 0
        var luminanceSum = 0.0
        var minLuminance = 255.0
        var maxLuminance = 0.0
        var nonBlackPixels = 0

        var y = 0
        while (y < height && samples < sampleBudget) {
            var x = 0
            while (x < width && samples < sampleBudget) {
                val rgb = image.getRGB(x, y)
                val r = (rgb shr 16) and 0xFF
                val g = (rgb shr 8) and 0xFF
                val b = rgb and 0xFF
                val luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
                luminanceSum += luminance
                minLuminance = minOf(minLuminance, luminance)
                maxLuminance = maxOf(maxLuminance, luminance)
                if (luminance > 12.0) {
                    nonBlackPixels += 1
                }
                samples += 1
                x += stepX
            }
            y += stepY
        }

        if (samples == 0) return true
        val average = luminanceSum / samples
        val dynamicRange = maxLuminance - minLuminance
        val nonBlackRatio = nonBlackPixels.toDouble() / samples.toDouble()
        return average < 14.0 && dynamicRange < 28.0 && nonBlackRatio < 0.12
    }

    private fun runCommand(command: List<String>): Boolean {
        return try {
            val process = ProcessBuilder(command)
                .redirectErrorStream(true)
                .start()
            val output = process.inputStream.bufferedReader().use { it.readText() }
            val exit = process.waitFor()
            if (exit != 0) {
                logger.warn("Image conversion command failed: {} (exit={}) output={}", command.joinToString(" "), exit, output.take(600))
                false
            } else {
                true
            }
        } catch (exception: Exception) {
            logger.warn("Image conversion command not available: {}", command.firstOrNull() ?: "unknown", exception)
            false
        }
    }

    companion object {
        val SUPPORTED_CONTENT_TYPES = setOf("image/png", "image/jpeg", "image/gif", "image/webp")
    }
}
