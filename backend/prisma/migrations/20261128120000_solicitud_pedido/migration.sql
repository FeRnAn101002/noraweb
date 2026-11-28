-- Pedidos para otros días: solicitud que el negocio aprueba antes de cobrar
ALTER TABLE `pedido` MODIFY `estado` ENUM('SOLICITADO', 'PENDIENTE_PAGO', 'VERIFICANDO_PAGO', 'ABIERTO', 'CONFIRMADO', 'LISTO', 'ENTREGADO', 'PAGADO', 'CANCELADO') NOT NULL;

ALTER TABLE `pedido` ADD COLUMN `aprobado_at` DATETIME(3) NULL;
