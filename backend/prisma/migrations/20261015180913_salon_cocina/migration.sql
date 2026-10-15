-- AlterTable
ALTER TABLE `comanda` ADD COLUMN `entregada_at` DATETIME(3) NULL,
    ADD COLUMN `iniciada_at` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `pedido` ADD COLUMN `comensales` INTEGER NULL,
    ADD COLUMN `cuenta_solicitada_at` DATETIME(3) NULL;
