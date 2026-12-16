package com.redclubes.backend.usuarios;

public class CredencialesInvalidasException extends RuntimeException {

    public CredencialesInvalidasException() {
        super("Usuario, correo o contrasena incorrectos");
    }
}
