package com.redclubes.backend.usuarios;

import java.util.Locale;

final class IdentificadorAcceso {
    private IdentificadorAcceso() {}
    static String normalizar(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }
    static String username(String value) {
        String normalizado=normalizar(value);
        if(normalizado.isEmpty()) return null;
        if(!normalizado.matches("[a-z][a-z0-9._-]{2,49}")) {
            throw new IllegalArgumentException("El usuario debe tener entre 3 y 50 caracteres, comenzar con una letra y usar letras sin acentos, números, punto, guion o guion bajo");
        }
        return normalizado;
    }
    static String email(String value) {
        String normalizado=normalizar(value);
        if(normalizado.isEmpty()) return null;
        if(normalizado.length()>254 || !normalizado.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))
            throw new IllegalArgumentException("Ingresá un correo electrónico válido");
        return normalizado;
    }
    static void exigirDisponibles(UsuarioRepository usuarios,String username,String email,Long propioId) {
        if(username!=null && usuarios.findByUsernameIgnoreCase(username)
                .filter(u -> !u.getId().equals(propioId)).isPresent())
            throw new IllegalArgumentException("El nombre de usuario ya está en uso");
        if(email!=null && usuarios.findByEmailIgnoreCase(email)
                .filter(u -> !u.getId().equals(propioId)).isPresent())
            throw new IllegalArgumentException("El correo electrónico ya está en uso");
    }
}
