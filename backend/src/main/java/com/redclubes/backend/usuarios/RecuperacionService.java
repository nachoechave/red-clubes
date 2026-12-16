package com.redclubes.backend.usuarios;

import com.redclubes.backend.auditoria.AuditoriaService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.*;
import org.springframework.scheduling.annotation.Scheduled;
import java.time.*;
import java.net.URI;
import java.util.Locale;

@Service
public class RecuperacionService {
    private final UsuarioRepository usuarios;
    private final RecuperacionPasswordRepository solicitudes;
    private final SesionUsuarioRepository sesiones;
    private final SessionTokenService tokens;
    private final PasswordService passwords;
    private final RecuperacionLimiter limites;
    private final RecuperacionMailService mail;
    private final AuditoriaService auditoria;
    private final Clock clock;
    private final String baseUrl;
    public RecuperacionService(UsuarioRepository usuarios, RecuperacionPasswordRepository solicitudes,
            SesionUsuarioRepository sesiones, SessionTokenService tokens, PasswordService passwords,
            RecuperacionLimiter limites, RecuperacionMailService mail, AuditoriaService auditoria, Clock clock,
            @Value("${redclubes.recovery.public-url:}") String baseUrl) {
        this.usuarios=usuarios; this.solicitudes=solicitudes; this.sesiones=sesiones;
        this.tokens=tokens; this.passwords=passwords; this.limites=limites; this.mail=mail;
        this.auditoria=auditoria; this.clock=clock;
        if (!baseUrl.isBlank()) {
            URI uri=URI.create(baseUrl);
            if (!"https".equals(uri.getScheme()) || uri.getHost()==null || uri.getRawQuery()!=null
                    || uri.getRawFragment()!=null || uri.getUserInfo()!=null)
                throw new IllegalArgumentException("RECOVERY_PUBLIC_URL debe ser una URL HTTPS sin consulta ni fragmento");
        }
        this.baseUrl=baseUrl.replaceAll("/+$", "");
    }
    @Transactional
    public void solicitar(String identificador, String ip) {
        // Siempre la misma respuesta, incluso si no existe, está inactivo o no tiene correo.
        if (!limites.permitir("ip:"+tokens.hash(ip == null ? "unknown" : ip),20) || baseUrl.isBlank()) return;
        String id=identificador.trim().toLowerCase(Locale.ROOT);
        Usuario encontrado=(id.contains("@") ? usuarios.findByEmailIgnoreCase(id)
                : usuarios.findByUsernameIgnoreCase(id)).orElse(null);
        String clave=encontrado==null ? "desconocido:"+tokens.hash(id) : "cuenta:"+encontrado.getId();
        if (!limites.permitir(clave,3) || encontrado==null) return;
        Usuario usuario=usuarios.findByIdForUpdate(encontrado.getId()).orElse(null);
        if (usuario==null || usuario.getEstado()!=EstadoUsuario.ACTIVO || usuario.getEmail()==null) return;
        String token=tokens.generarToken();
        solicitudes.deleteByUsuarioId(usuario.getId()); solicitudes.flush();
        var solicitud=new RecuperacionPassword();
        solicitud.usuarioId=usuario.getId(); solicitud.tokenHash=tokens.hash(token);
        solicitud.email=usuario.getEmail(); solicitud.passwordHash=usuario.getPasswordHash();
        solicitud.vence=clock.instant().plusSeconds(900);
        solicitudes.save(solicitud);
        String email=usuario.getEmail();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { mail.enviar(email,baseUrl+"/login#recuperar="+token); }
        });
    }
    @Transactional
    public void restablecer(String token, String password, String ip) {
        if (!limites.permitir("confirmar:"+tokens.hash(ip == null ? "unknown" : ip),20)) throw invalido();
        var solicitud=solicitudes.findByTokenHash(tokens.hash(token)).orElseThrow(this::invalido);
        Usuario usuario=usuarios.findByIdForUpdate(solicitud.usuarioId).orElseThrow(this::invalido);
        // Releer después del bloqueo evita reutilizar un enlace en dos peticiones concurrentes.
        solicitud=solicitudes.findByTokenHash(tokens.hash(token)).orElseThrow(this::invalido);
        if (!solicitud.vence.isAfter(clock.instant()) || usuario.getEstado()!=EstadoUsuario.ACTIVO
                || !solicitud.email.equals(usuario.getEmail())
                || !solicitud.passwordHash.equals(usuario.getPasswordHash())) throw invalido();
        usuario.setPasswordHash(passwords.generarHash(password));
        usuario.setDebeCambiarPassword(false);
        usuarios.save(usuario);
        sesiones.deleteByUsuarioId(usuario.getId());
        solicitudes.deleteByUsuarioId(usuario.getId());
        auditoria.registrar(usuario,null,"RECUPERACION_PASSWORD","USUARIO",usuario.getId(),
                "Contraseña restablecida mediante enlace de correo");
    }
    private IllegalArgumentException invalido() {
        return new IllegalArgumentException("El enlace es inválido o venció. Solicitá uno nuevo.");
    }
    @Scheduled(cron="0 0 * * * *") @Transactional
    public void limpiar() { solicitudes.deleteByVenceBefore(clock.instant()); }
}
