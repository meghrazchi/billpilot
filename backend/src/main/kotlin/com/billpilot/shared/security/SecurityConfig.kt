package com.billpilot.shared.security

import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.core.convert.converter.Converter
import org.springframework.http.HttpMethod
import org.springframework.security.authentication.AbstractAuthenticationToken
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity
import org.springframework.security.config.http.SessionCreationPolicy
import org.springframework.security.core.GrantedAuthority
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.security.oauth2.jwt.JwtDecoder
import org.springframework.security.oauth2.jwt.JwtValidators
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter
import org.springframework.security.web.SecurityFilterChain
import org.springframework.security.web.authentication.HttpStatusEntryPoint
import org.springframework.security.web.access.AccessDeniedHandlerImpl
import org.springframework.web.cors.CorsConfiguration
import org.springframework.web.cors.CorsConfigurationSource
import org.springframework.web.cors.UrlBasedCorsConfigurationSource
import jakarta.annotation.PostConstruct
import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
class SecurityConfig(
    @Value("\${auth0.audience}") private val audience: String,
    @Value("\${auth0.roles-claim}") private val rolesClaim: String,
    @Value("\${spring.security.oauth2.resourceserver.jwt.issuer-uri}") private val issuer: String,
    @Value("\${app.cors.allowed-origins}") private val allowedOrigins: List<String>
) {
    private val logger = LoggerFactory.getLogger(SecurityConfig::class.java)

    @PostConstruct
    fun checkConfiguration() {
        check(issuer.isNotBlank() && "YOUR_" !in issuer) { "AUTH0_ISSUER_URI must be set to your Auth0 tenant" }
        check(audience.isNotBlank()) { "AUTH0_AUDIENCE must be set" }
        check(allowedOrigins.none { it == "*" }) { "CORS_ALLOWED_ORIGINS must list exact origins" }
        logger.info("Auth0 resource server configured with issuer={} audience={} rolesClaim={}", issuer, audience, rolesClaim)
    }

    @Bean
    fun securityFilterChain(http: HttpSecurity): SecurityFilterChain =
        http
            .csrf { it.disable() }
            .cors { }
            .sessionManagement { it.sessionCreationPolicy(SessionCreationPolicy.STATELESS) }
            .authorizeHttpRequests {
                it.requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                    .requestMatchers("/health", "/api/public/**").permitAll()
                    .requestMatchers("/api/**").authenticated()
                    .anyRequest().permitAll()
            }
            .oauth2ResourceServer {
                it.jwt { jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter()) }
            }
            .exceptionHandling {
                it.authenticationEntryPoint(HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED))
                    .accessDeniedHandler(AccessDeniedHandlerImpl())
            }
            .build()

    @Bean
    fun jwtDecoder(): JwtDecoder {
        val issuerBase = issuer.trimEnd('/')
        val decoder = NimbusJwtDecoder.withJwkSetUri("$issuerBase/.well-known/jwks.json").build()
        val validator = DelegatingOAuth2TokenValidator(
            JwtValidators.createDefaultWithIssuer(issuer),
            AudienceValidator(audience)
        )
        decoder.setJwtValidator(validator)
        return decoder
    }

    @Bean
    fun corsConfigurationSource(): CorsConfigurationSource {
        val configuration = CorsConfiguration()
        configuration.allowedOrigins = allowedOrigins.map { it.trim().trimEnd('/') }
        configuration.allowedMethods = listOf("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
        configuration.allowedHeaders = listOf("Authorization", "Content-Type", "X-Workspace-Id")
        configuration.allowCredentials = true

        val source = UrlBasedCorsConfigurationSource()
        source.registerCorsConfiguration("/**", configuration)
        return source
    }

    private fun jwtAuthenticationConverter(): Converter<Jwt, AbstractAuthenticationToken> {
        val converter = JwtAuthenticationConverter()
        converter.setJwtGrantedAuthoritiesConverter { jwt -> authoritiesFrom(jwt) }
        return converter
    }

    private fun authoritiesFrom(jwt: Jwt): Collection<GrantedAuthority> {
        val permissions = jwt.getClaimAsStringList("permissions").orEmpty()
            .map { SimpleGrantedAuthority(it) }

        val roles = jwt.getClaimAsStringList(rolesClaim).orEmpty()
            .map { role -> SimpleGrantedAuthority("ROLE_${role.uppercase()}") }

        return permissions + roles
    }
}
