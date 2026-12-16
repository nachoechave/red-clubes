package com.redclubes.backend.socios;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.AssertTrue;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record ActualizarSocioRequest(
        String nombre,
        String apellido,
        @Pattern(regexp = "(\\d{7,10})?", message = "El DNI debe contener entre 7 y 10 digitos")
        String dni,
        @NotBlank(message = "El estado es obligatorio")
        @Pattern(regexp = "ACTIVO|INACTIVO", message = "El estado debe ser ACTIVO o INACTIVO")
        String estado,
        @Size(max = 30, message = "El telefono no puede superar 30 caracteres")
        String telefono,
        @Email(message = "El email no tiene un formato valido")
        @Size(max = 120, message = "El email no puede superar 120 caracteres")
        String email,
        @Past(message = "La fecha de nacimiento debe ser anterior a hoy")
        LocalDate fechaNacimiento,
        @Size(max = 200, message = "La direccion no puede superar 200 caracteres")
        String direccion,
        @Size(max = 100, message = "El contacto de emergencia no puede superar 100 caracteres")
        String emergenciaNombre,
        @Size(max = 30, message = "El telefono de emergencia no puede superar 30 caracteres")
        String emergenciaTelefono,
        @Size(max = 50, message = "La relacion de emergencia no puede superar 50 caracteres")
        String emergenciaRelacion,
        String tipoPersona,
        String razonSocial
) {
    // Compatibilidad con integraciones y llamadas Java previas al tipo de persona.
    public ActualizarSocioRequest(String nombre, String apellido, String dni, String estado,
            String telefono, String email, LocalDate fechaNacimiento, String direccion,
            String emergenciaNombre, String emergenciaTelefono, String emergenciaRelacion) {
        this(nombre, apellido, dni, estado, telefono, email, fechaNacimiento, direccion,
                emergenciaNombre, emergenciaTelefono, emergenciaRelacion, "PERSONA", null);
    }

    @JsonIgnore
    @AssertTrue(message = "Identidad inválida: empresa requiere razón social (2-200); persona requiere al menos nombre o apellido (2-50)")
    public boolean isIdentidadValida() {
        return IdentidadSocio.de(tipoPersona, razonSocial, nombre, apellido).error() == null;
    }
}
