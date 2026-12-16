package com.redclubes.backend.usuarios;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth/recuperacion")
public class RecuperacionController {
    private final RecuperacionService service;
    public RecuperacionController(RecuperacionService service) { this.service=service; }
    public record Solicitar(@NotBlank @Size(max=254) String identificador) {}
    public record Restablecer(@NotBlank @Pattern(regexp="[A-Za-z0-9_-]{43}") String token,
            @NotBlank @Size(min=8,max=80) String password) {}
    public record Mensaje(String mensaje) {}
    @PostMapping
    public Mensaje solicitar(@Valid @RequestBody Solicitar request, HttpServletRequest http) {
        service.solicitar(request.identificador(),http.getRemoteAddr());
        return new Mensaje("Si la cuenta tiene un correo asociado, recibirás un enlace para restablecer tu contraseña.");
    }
    @PostMapping("/restablecer")
    public Mensaje restablecer(@Valid @RequestBody Restablecer request, HttpServletRequest http) {
        service.restablecer(request.token(),request.password(),http.getRemoteAddr());
        return new Mensaje("Contraseña actualizada. Ingresá con tu nueva contraseña.");
    }
}
