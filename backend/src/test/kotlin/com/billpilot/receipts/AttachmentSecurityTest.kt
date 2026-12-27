package com.billpilot.receipts

import com.billpilot.support.IntegrationTest
import org.junit.jupiter.api.Test
import org.springframework.http.HttpMethod
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.header
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.util.UUID
import javax.imageio.ImageIO

class AttachmentSecurityTest : IntegrationTest() {
    private val png = ByteArrayOutputStream()
        .also { ImageIO.write(BufferedImage(2, 2, BufferedImage.TYPE_INT_RGB), "png", it) }
        .toByteArray()

    private fun upload(user: User, workspace: UUID, bytes: ByteArray, type: String) = mockMvc.perform(
        multipart("/api/receipts/attachments")
            .file(MockMultipartFile("file", "receipt.html", type, bytes))
            .with(user.token())
            .header("X-Workspace-Id", workspace)
    )

    @Test
    fun `a file that is not an image is refused whatever type it claims`() {
        val owner = newUser()
        val workspace = createWorkspace(owner)
        val html = "<script>alert(1)</script>".toByteArray()

        upload(owner, workspace, html, "text/html").andExpect(status().isUnsupportedMediaType)
        upload(owner, workspace, html, "image/png").andExpect(status().isUnsupportedMediaType)
    }

    @Test
    fun `files are only served to members and cannot run scripts`() {
        val owner = newUser()
        val workspace = createWorkspace(owner)
        val url = upload(owner, workspace, png, "text/html").andExpect(status().isOk).json().get("attachmentUrl").asText()

        call(HttpMethod.GET, url, owner, workspace)
            .andExpect(status().isOk)
            .andExpect(content().contentType("image/png"))
            .andExpect(header().string("Content-Security-Policy", "default-src 'none'; sandbox"))
            .andExpect(header().string("X-Content-Type-Options", "nosniff"))

        mockMvc.perform(get(url).header("X-Workspace-Id", workspace)).andExpect(status().isUnauthorized)
        val outsider = newUser("outsider")
        call(HttpMethod.GET, url, outsider, workspace).andExpect(status().isForbidden)
        call(HttpMethod.GET, url, outsider, createWorkspace(outsider)).andExpect(status().isNotFound)
    }

    @Test
    fun `script links cannot be stored as attachments`() {
        val owner = newUser()
        val workspace = createWorkspace(owner)
        val body = expense(createAccount(owner, workspace), expenseCategory(workspace), "1.00")

        call(HttpMethod.POST, "/api/transactions", owner, workspace, body + ("attachmentUrl" to "javascript:alert(1)"))
            .andExpect(status().isBadRequest)
    }
}
