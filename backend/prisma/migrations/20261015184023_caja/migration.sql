-- AlterTable
ALTER TABLE `comprobante` ADD COLUMN `tipo_solicitado` ENUM('NOTA_VENTA', 'BOLETA', 'FACTURA', 'NOTA_CREDITO') NULL;
