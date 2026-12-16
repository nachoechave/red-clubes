package com.redclubes.backend.usuarios;

import org.springframework.stereotype.Component;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

/** Límites independientes por IP y por cuenta, con memoria acotada. */
@Component
public class RecuperacionLimiter {
    private final Map<String, Ventana> entradas = new HashMap<>();
    private record Ventana(Instant inicio, int cantidad) {}
    public synchronized boolean permitir(String clave, int maximo) {
        Instant now = Instant.now();
        entradas.entrySet().removeIf(e -> e.getValue().inicio().plusSeconds(900).isBefore(now));
        Ventana v = entradas.get(clave);
        if (v == null && entradas.size() >= 10000) return false;
        if (v != null && v.cantidad() >= maximo) return false;
        entradas.put(clave, new Ventana(v == null ? now : v.inicio(), v == null ? 1 : v.cantidad()+1));
        return true;
    }
}
