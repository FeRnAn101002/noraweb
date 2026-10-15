-- CreateTable
CREATE TABLE `usuario` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombres` VARCHAR(120) NOT NULL,
    `email` VARCHAR(160) NOT NULL,
    `celular` VARCHAR(20) NULL,
    `password_hash` VARCHAR(100) NOT NULL,
    `pin_hash` VARCHAR(100) NULL,
    `rol` ENUM('CLIENTE', 'MOZO', 'CAJERO', 'COCINA', 'ADMIN') NOT NULL DEFAULT 'CLIENTE',
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `consentimiento_at` DATETIME(3) NULL,
    `intentos_fallidos` INTEGER NOT NULL DEFAULT 0,
    `bloqueado_hasta` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `usuario_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `categoria` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(80) NOT NULL,
    `orden` INTEGER NOT NULL DEFAULT 0,
    `activo` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `categoria_nombre_key`(`nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `producto` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `categoria_id` INTEGER NOT NULL,
    `nombre` VARCHAR(120) NOT NULL,
    `descripcion` VARCHAR(500) NULL,
    `precio` DECIMAL(8, 2) NOT NULL,
    `imagen_url` VARCHAR(255) NULL,
    `tipo_stock` ENUM('DIARIO', 'CONTINUO') NOT NULL DEFAULT 'DIARIO',
    `admite_corte` BOOLEAN NOT NULL DEFAULT false,
    `producto_base_id` INTEGER NULL,
    `porciones_por_unidad` INTEGER NOT NULL DEFAULT 1,
    `anticipacion_dias` INTEGER NOT NULL DEFAULT 0,
    `stock_actual` INTEGER NULL,
    `orden` INTEGER NOT NULL DEFAULT 0,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_diario` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `producto_id` INTEGER NOT NULL,
    `fecha` DATE NOT NULL,
    `produccion` INTEGER NULL,
    `cupo_preventa` INTEGER NOT NULL DEFAULT 0,
    `vendido` INTEGER NOT NULL DEFAULT 0,
    `reservado` INTEGER NOT NULL DEFAULT 0,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `stock_diario_producto_id_fecha_key`(`producto_id`, `fecha`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `mesa` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `numero` INTEGER NOT NULL,
    `capacidad` INTEGER NOT NULL DEFAULT 4,
    `zona` VARCHAR(40) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `mesa_numero_key`(`numero`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pedido` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `codigo` VARCHAR(12) NOT NULL,
    `canal` ENUM('WEB', 'SALON', 'MOSTRADOR') NOT NULL,
    `estado` ENUM('PENDIENTE_PAGO', 'ABIERTO', 'CONFIRMADO', 'LISTO', 'ENTREGADO', 'PAGADO', 'CANCELADO') NOT NULL,
    `cliente_id` INTEGER NULL,
    `mozo_id` INTEGER NULL,
    `fecha_recojo` DATETIME(3) NULL,
    `codigo_recojo` VARCHAR(8) NULL,
    `reserva_expira_at` DATETIME(3) NULL,
    `total` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `nota` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `cerrado_at` DATETIME(3) NULL,

    UNIQUE INDEX `pedido_codigo_key`(`codigo`),
    UNIQUE INDEX `pedido_codigo_recojo_key`(`codigo_recojo`),
    INDEX `pedido_canal_estado_idx`(`canal`, `estado`),
    INDEX `pedido_fecha_recojo_idx`(`fecha_recojo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pedido_mesa` (
    `pedido_id` INTEGER NOT NULL,
    `mesa_id` INTEGER NOT NULL,

    PRIMARY KEY (`pedido_id`, `mesa_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pedido_item` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pedido_id` INTEGER NOT NULL,
    `producto_id` INTEGER NOT NULL,
    `comanda_id` INTEGER NULL,
    `cantidad` INTEGER NOT NULL,
    `precio_unitario` DECIMAL(8, 2) NOT NULL,
    `corte` ENUM('BORDE', 'CENTRO', 'ESQUINA', 'MAS_DORADO') NULL,
    `nota` VARCHAR(160) NULL,
    `anulado` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `comanda` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pedido_id` INTEGER NOT NULL,
    `numero` INTEGER NOT NULL,
    `estado` ENUM('NUEVA', 'EN_PREPARACION', 'LISTA', 'ENTREGADA') NOT NULL DEFAULT 'NUEVA',
    `impresa_at` DATETIME(3) NULL,
    `lista_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `comanda_estado_idx`(`estado`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sesion_caja` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `cajero_id` INTEGER NOT NULL,
    `monto_inicial` DECIMAL(10, 2) NOT NULL,
    `efectivo_sistema` DECIMAL(10, 2) NULL,
    `efectivo_contado` DECIMAL(10, 2) NULL,
    `diferencia` DECIMAL(10, 2) NULL,
    `observacion` VARCHAR(255) NULL,
    `abierta_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `cerrada_at` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `movimiento_caja` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sesion_caja_id` INTEGER NOT NULL,
    `tipo` ENUM('INGRESO', 'EGRESO') NOT NULL,
    `monto` DECIMAL(10, 2) NOT NULL,
    `motivo` VARCHAR(160) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pago` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pedido_id` INTEGER NOT NULL,
    `sesion_caja_id` INTEGER NULL,
    `usuario_id` INTEGER NULL,
    `metodo` ENUM('EFECTIVO', 'YAPE', 'TARJETA', 'PASARELA') NOT NULL,
    `estado` ENUM('PENDIENTE', 'APROBADO', 'RECHAZADO', 'REEMBOLSADO') NOT NULL DEFAULT 'PENDIENTE',
    `monto` DECIMAL(10, 2) NOT NULL,
    `recibido` DECIMAL(10, 2) NULL,
    `vuelto` DECIMAL(10, 2) NULL,
    `etiqueta` VARCHAR(40) NULL,
    `referencia` VARCHAR(80) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pago_item` (
    `pago_id` INTEGER NOT NULL,
    `pedido_item_id` INTEGER NOT NULL,
    `cantidad` INTEGER NOT NULL,

    PRIMARY KEY (`pago_id`, `pedido_item_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `evento_pasarela` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `proveedor` VARCHAR(30) NOT NULL,
    `transaccion_id` VARCHAR(80) NOT NULL,
    `firma_valida` BOOLEAN NOT NULL,
    `procesado` BOOLEAN NOT NULL DEFAULT false,
    `payload` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `evento_pasarela_proveedor_transaccion_id_key`(`proveedor`, `transaccion_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `serie_comprobante` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tipo` ENUM('NOTA_VENTA', 'BOLETA', 'FACTURA', 'NOTA_CREDITO') NOT NULL,
    `serie` VARCHAR(4) NOT NULL,
    `correlativo` INTEGER NOT NULL DEFAULT 0,
    `activo` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `serie_comprobante_serie_key`(`serie`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `comprobante` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pedido_id` INTEGER NOT NULL,
    `pago_id` INTEGER NULL,
    `tipo` ENUM('NOTA_VENTA', 'BOLETA', 'FACTURA', 'NOTA_CREDITO') NOT NULL,
    `serie` VARCHAR(4) NOT NULL,
    `numero` INTEGER NOT NULL,
    `doc_tipo` ENUM('NINGUNO', 'DNI', 'RUC', 'CE') NOT NULL DEFAULT 'NINGUNO',
    `doc_numero` VARCHAR(15) NULL,
    `razon_social` VARCHAR(200) NULL,
    `direccion` VARCHAR(200) NULL,
    `op_gravada` DECIMAL(10, 2) NOT NULL,
    `igv` DECIMAL(10, 2) NOT NULL,
    `total` DECIMAL(10, 2) NOT NULL,
    `estado_sunat` ENUM('NO_APLICA', 'PENDIENTE', 'ACEPTADO', 'RECHAZADO') NOT NULL DEFAULT 'NO_APLICA',
    `externo_id` VARCHAR(80) NULL,
    `comprobante_ref_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `comprobante_pago_id_key`(`pago_id`),
    UNIQUE INDEX `comprobante_serie_numero_key`(`serie`, `numero`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `auditoria` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `usuario_id` INTEGER NULL,
    `entidad` VARCHAR(40) NOT NULL,
    `entidad_id` INTEGER NOT NULL,
    `accion` VARCHAR(40) NOT NULL,
    `motivo` VARCHAR(255) NULL,
    `datos` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `auditoria_entidad_entidad_id_idx`(`entidad`, `entidad_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `configuracion` (
    `clave` VARCHAR(60) NOT NULL,
    `valor` JSON NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`clave`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reclamo` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `codigo` VARCHAR(20) NOT NULL,
    `tipo` ENUM('RECLAMO', 'QUEJA') NOT NULL,
    `nombres` VARCHAR(160) NOT NULL,
    `doc_tipo` ENUM('NINGUNO', 'DNI', 'RUC', 'CE') NOT NULL,
    `doc_numero` VARCHAR(15) NOT NULL,
    `email` VARCHAR(160) NOT NULL,
    `telefono` VARCHAR(20) NULL,
    `monto_reclamado` DECIMAL(10, 2) NULL,
    `detalle` TEXT NOT NULL,
    `pedido_cliente` TEXT NULL,
    `respuesta` TEXT NULL,
    `respondido_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `reclamo_codigo_key`(`codigo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `producto` ADD CONSTRAINT `producto_categoria_id_fkey` FOREIGN KEY (`categoria_id`) REFERENCES `categoria`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `producto` ADD CONSTRAINT `producto_producto_base_id_fkey` FOREIGN KEY (`producto_base_id`) REFERENCES `producto`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_diario` ADD CONSTRAINT `stock_diario_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `producto`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedido` ADD CONSTRAINT `pedido_cliente_id_fkey` FOREIGN KEY (`cliente_id`) REFERENCES `usuario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedido` ADD CONSTRAINT `pedido_mozo_id_fkey` FOREIGN KEY (`mozo_id`) REFERENCES `usuario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedido_mesa` ADD CONSTRAINT `pedido_mesa_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedido`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedido_mesa` ADD CONSTRAINT `pedido_mesa_mesa_id_fkey` FOREIGN KEY (`mesa_id`) REFERENCES `mesa`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedido_item` ADD CONSTRAINT `pedido_item_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedido`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedido_item` ADD CONSTRAINT `pedido_item_producto_id_fkey` FOREIGN KEY (`producto_id`) REFERENCES `producto`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pedido_item` ADD CONSTRAINT `pedido_item_comanda_id_fkey` FOREIGN KEY (`comanda_id`) REFERENCES `comanda`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `comanda` ADD CONSTRAINT `comanda_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedido`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sesion_caja` ADD CONSTRAINT `sesion_caja_cajero_id_fkey` FOREIGN KEY (`cajero_id`) REFERENCES `usuario`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `movimiento_caja` ADD CONSTRAINT `movimiento_caja_sesion_caja_id_fkey` FOREIGN KEY (`sesion_caja_id`) REFERENCES `sesion_caja`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pago` ADD CONSTRAINT `pago_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedido`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pago` ADD CONSTRAINT `pago_sesion_caja_id_fkey` FOREIGN KEY (`sesion_caja_id`) REFERENCES `sesion_caja`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pago` ADD CONSTRAINT `pago_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pago_item` ADD CONSTRAINT `pago_item_pago_id_fkey` FOREIGN KEY (`pago_id`) REFERENCES `pago`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pago_item` ADD CONSTRAINT `pago_item_pedido_item_id_fkey` FOREIGN KEY (`pedido_item_id`) REFERENCES `pedido_item`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `comprobante` ADD CONSTRAINT `comprobante_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedido`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `comprobante` ADD CONSTRAINT `comprobante_pago_id_fkey` FOREIGN KEY (`pago_id`) REFERENCES `pago`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `auditoria` ADD CONSTRAINT `auditoria_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
