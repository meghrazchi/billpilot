package com.billpilot.workspaces

import com.fasterxml.jackson.databind.ObjectMapper
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.json.JsonTest

@JsonTest
class WorkspaceDtosTest {
    @Autowired
    private lateinit var objectMapper: ObjectMapper

    @Test
    fun `deserializes create workspace request`() {
        val request = objectMapper.readValue(
            """{"name":"Benza Group"}""",
            CreateWorkspaceRequest::class.java
        )

        assertThat(request.name).isEqualTo("Benza Group")
    }
}
