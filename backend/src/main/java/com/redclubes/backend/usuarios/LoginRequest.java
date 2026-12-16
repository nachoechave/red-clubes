package com.redclubes.backend.usuarios;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import com.fasterxml.jackson.annotation.JsonAlias;

public record LoginRequest(
        @NotBlank(message = "El usuario o correo es obligatorio")
        @Size(max = 254)
        @JsonAlias("dni")
        String identificador,

        @NotBlank(message = "La contrasena es obligatoria")
        String password
) {
}
