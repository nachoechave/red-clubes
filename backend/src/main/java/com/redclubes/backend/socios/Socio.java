package com.redclubes.backend.socios;

import com.redclubes.backend.clubes.Club;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.AssertTrue;
import jakarta.persistence.Column;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

@Entity
public class Socio {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    
    @Size(max = 50)
    private String nombre = "";

    @Size(max = 50)
    private String apellido = "";

    @Column(nullable = false, length = 10)
    private String tipoPersona = "PERSONA";

    @Column(length = 200)
    private String razonSocial;

    public String getTipoPersona() { return tipoPersona; }
    public void setTipoPersona(String value) { tipoPersona = value; }
    public String getRazonSocial() { return razonSocial; }
    public void setRazonSocial(String value) { razonSocial = value; }

    @AssertTrue(message = "La identidad del participante no es válida")
    public boolean isIdentidadValida() {
        return IdentidadSocio.de(tipoPersona, razonSocial, nombre, apellido).error() == null;
    }

    @Size(min = 7, max = 10, message = "El DNI debe tener entre 7 y 10 caracteres")
    private String dni;

    @NotBlank(message = "El estado es obligatorio")
    private String estado;

    private String telefono;

    private String email;

    private LocalDate fechaNacimiento;

    private LocalDate fechaAlta;

    private Integer numeroSocio;

    private String direccion;

    private String emergenciaNombre;

    private String emergenciaTelefono;

    private String emergenciaRelacion;

    @ManyToOne
    private Club club;

    public Socio() {
    }

    public Socio(Long id, String nombre, String apellido, String dni, String estado) {
        this.id = id;
        this.nombre = nombre;
        this.apellido = apellido;
        this.dni = normalizarDni(dni);
        this.estado = estado;
    }

    public Long getId() {
        return id;
    }

    public String getNombre() {
        // Compatibilidad: cuotas, recibos y reportes previos muestran la razón social.
        return "EMPRESA".equals(tipoPersona) ? razonSocial : nombre;
    }

    public String getApellido() {
        return apellido;
    }

    public String getDni() {
        return dni;
    }

    public String getEstado() {
        return estado;
    }

    public Club getClub() {
        return club;
    }

    public String getTelefono() {
        return telefono;
    }

    public String getEmail() {
        return email;
    }

    public LocalDate getFechaNacimiento() {
        return fechaNacimiento;
    }

    public LocalDate getFechaAlta() {
        return fechaAlta;
    }

    public Integer getNumeroSocio() {
        return numeroSocio;
    }

    public String getDireccion() {
        return direccion;
    }

    public String getEmergenciaNombre() {
        return emergenciaNombre;
    }

    public String getEmergenciaTelefono() {
        return emergenciaTelefono;
    }

    public String getEmergenciaRelacion() {
        return emergenciaRelacion;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public void setNombre(String nombre) {
        this.nombre = nombre;
    }

    public void setApellido(String apellido) {
        this.apellido = apellido;
    }

    public void setDni(String dni) {
        this.dni = normalizarDni(dni);
    }

    public void setEstado(String estado) {
        this.estado = estado;
    }

    public void setClub(Club club) {
        this.club = club;
    }

    public void setTelefono(String telefono) {
        this.telefono = telefono;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public void setFechaNacimiento(LocalDate fechaNacimiento) {
        this.fechaNacimiento = fechaNacimiento;
    }

    public void setFechaAlta(LocalDate fechaAlta) {
        this.fechaAlta = fechaAlta;
    }

    public void setNumeroSocio(Integer numeroSocio) {
        this.numeroSocio = numeroSocio;
    }

    public void setDireccion(String direccion) {
        this.direccion = direccion;
    }

    public void setEmergenciaNombre(String emergenciaNombre) {
        this.emergenciaNombre = emergenciaNombre;
    }

    public void setEmergenciaTelefono(String emergenciaTelefono) {
        this.emergenciaTelefono = emergenciaTelefono;
    }

    public void setEmergenciaRelacion(String emergenciaRelacion) {
        this.emergenciaRelacion = emergenciaRelacion;
    }

    private static String normalizarDni(String dni) {
        if (dni == null) {
            return null;
        }
        String limpio = dni.trim();
        return limpio.isEmpty() ? null : limpio;
    }
}
