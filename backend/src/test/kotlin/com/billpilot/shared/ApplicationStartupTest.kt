package com.billpilot.shared

import com.billpilot.support.IntegrationTest
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpMethod
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.header
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

class ApplicationStartupTest : IntegrationTest() {
    @Value("\${spring.jpa.hibernate.ddl-auto}")
    lateinit var ddlAuto: String

    @Test
    fun `starts with a schema that is built by migrations and only validated by Hibernate`() {
        assertThat(ddlAuto).isEqualTo("validate")
    }

    @Test
    fun `the token debug endpoint does not exist outside the dev profile`() {
        call(HttpMethod.GET, "/api/debug/token", newUser()).andExpect(status().isNotFound)
    }

    @Test
    fun `only configured origins may call the API`() {
        fun preflight(origin: String) = mockMvc.perform(
            options("/api/workspaces").header(HttpHeaders.ORIGIN, origin)
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET")
        )
        preflight("http://localhost:4200")
            .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:4200"))
        preflight("https://evil.example").andExpect(status().isForbidden)
    }
}
