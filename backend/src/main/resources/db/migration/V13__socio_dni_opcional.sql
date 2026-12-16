-- El DNI del socio pasa a ser opcional: hay padrones historicos (por ejemplo
-- Bomberos) con socios sin documento registrado. La restriccion unica
-- (club_id, dni) se mantiene: MySQL admite varios NULL en un indice unico.
ALTER TABLE socio MODIFY COLUMN dni VARCHAR(10) NULL;
