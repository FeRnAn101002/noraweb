/*
  Warnings:

  - Added the required column `bien_descripcion` to the `reclamo` table without a default value. This is not possible if the table is not empty.
  - Added the required column `bien_tipo` to the `reclamo` table without a default value. This is not possible if the table is not empty.
  - Added the required column `domicilio` to the `reclamo` table without a default value. This is not possible if the table is not empty.
  - Added the required column `fecha_limite` to the `reclamo` table without a default value. This is not possible if the table is not empty.
  - Made the column `pedido_cliente` on table `reclamo` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE `comprobante` MODIFY `doc_tipo` ENUM('NINGUNO', 'DNI', 'RUC', 'CE', 'PASAPORTE') NOT NULL DEFAULT 'NINGUNO';

-- AlterTable
ALTER TABLE `reclamo` ADD COLUMN `apoderado` VARCHAR(160) NULL,
    ADD COLUMN `bien_descripcion` VARCHAR(500) NOT NULL,
    ADD COLUMN `bien_tipo` ENUM('PRODUCTO', 'SERVICIO') NOT NULL,
    ADD COLUMN `domicilio` VARCHAR(255) NOT NULL,
    ADD COLUMN `estado` ENUM('PENDIENTE', 'RESPONDIDO') NOT NULL DEFAULT 'PENDIENTE',
    ADD COLUMN `fecha_limite` DATE NOT NULL,
    ADD COLUMN `menor_edad` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `numero_pedido` VARCHAR(20) NULL,
    ADD COLUMN `respondido_por_id` INTEGER NULL,
    ADD COLUMN `respuesta_por` ENUM('CORREO', 'DOMICILIO') NOT NULL DEFAULT 'CORREO',
    MODIFY `doc_tipo` ENUM('NINGUNO', 'DNI', 'RUC', 'CE', 'PASAPORTE') NOT NULL,
    MODIFY `pedido_cliente` TEXT NOT NULL;

-- CreateIndex
CREATE INDEX `reclamo_estado_fecha_limite_idx` ON `reclamo`(`estado`, `fecha_limite`);

-- AddForeignKey
ALTER TABLE `reclamo` ADD CONSTRAINT `reclamo_respondido_por_id_fkey` FOREIGN KEY (`respondido_por_id`) REFERENCES `usuario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
