package com.redclubes.backend.socios;

import java.util.Locale;

/** Una sola regla de identidad para formularios, persistencia y ambos importadores. */
public record IdentidadSocio(String tipoPersona, String razonSocial, String nombre, String apellido) {
    public static IdentidadSocio de(String tipo, String razon, String nombre, String apellido) {
        String t = limpiar(tipo).toUpperCase(Locale.ROOT);
        return new IdentidadSocio(t.isEmpty() ? "PERSONA" : t, limpiar(razon), limpiar(nombre), limpiar(apellido));
    }

    public String error() {
        if (!tipoPersona.equals("PERSONA") && !tipoPersona.equals("EMPRESA")) {
            return "El tipo de persona debe ser PERSONA o EMPRESA";
        }
        if (tipoPersona.equals("EMPRESA")) {
            return razonSocial.length() < 2 || razonSocial.length() > 200
                    ? "La razón social debe tener entre 2 y 200 caracteres" : null;
        }
        if (!razonSocial.isEmpty()) return "La razón social corresponde únicamente a empresas";
        if (nombre.isEmpty() && apellido.isEmpty()) return "Completá al menos nombre o apellido";
        if ((!nombre.isEmpty() && nombre.length() < 2) || nombre.length() > 50)
            return "El nombre debe tener entre 2 y 50 caracteres cuando se informa";
        if ((!apellido.isEmpty() && apellido.length() < 2) || apellido.length() > 50)
            return "El apellido debe tener entre 2 y 50 caracteres cuando se informa";
        return null;
    }

    public void aplicar(Socio socio) {
        if (error() != null) throw new IllegalArgumentException(error());
        socio.setTipoPersona(tipoPersona);
        socio.setRazonSocial(tipoPersona.equals("EMPRESA") ? razonSocial : null);
        socio.setNombre(tipoPersona.equals("EMPRESA") ? "" : nombre);
        socio.setApellido(tipoPersona.equals("EMPRESA") ? "" : apellido);
        if (tipoPersona.equals("EMPRESA")) socio.setFechaNacimiento(null);
    }

    private static String limpiar(String value) { return value == null ? "" : value.trim(); }
}
