-- Los registros existentes siguen siendo personas. La razón social no se
-- deduce automáticamente de nombres históricos.
ALTER TABLE socio ADD COLUMN tipo_persona VARCHAR(10) NOT NULL DEFAULT 'PERSONA';
ALTER TABLE socio ADD COLUMN razon_social VARCHAR(200) NULL;
CREATE INDEX idx_socio_club_razon_social ON socio (club_id, razon_social);
