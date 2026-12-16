package com.redclubes.backend.usuarios;

import org.springframework.beans.factory.annotation.*;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.stereotype.Service;
import org.slf4j.LoggerFactory;

@Service
public class RecuperacionMailService {
    private final JavaMailSender sender;
    private final ThreadPoolTaskExecutor executor;
    private final String from;
    public RecuperacionMailService(JavaMailSender sender,
            @Qualifier("portalMailExecutor") ThreadPoolTaskExecutor executor,
            @Value("${redclubes.recovery.mail-from:noreply@example.invalid}") String from) {
        this.sender=sender; this.executor=executor; this.from=from;
    }
    public void enviar(String email, String enlace) {
        try {
            executor.execute(() -> {
                try {
                    var message = new SimpleMailMessage();
                    message.setFrom(from); message.setTo(email);
                    message.setSubject("Restablecer contraseña - Red Clubes");
                    message.setText("Solicitaste restablecer tu contraseña de Red Clubes.\n\n" + enlace
                        + "\n\nEl enlace vence en 15 minutos y se puede usar una sola vez. "
                        + "Si no lo solicitaste, ignorá este correo. Tu contraseña sigue vigente.");
                    sender.send(message);
                } catch (Exception e) { fallo(); }
            });
        } catch (org.springframework.core.task.TaskRejectedException e) { fallo(); }
    }
    private void fallo() {
        // Las excepciones del proveedor pueden incluir secretos o destinatarios.
        LoggerFactory.getLogger(getClass()).warn("No se pudo entregar un correo de recuperación");
    }
}
