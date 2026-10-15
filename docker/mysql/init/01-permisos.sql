-- Prisma Migrate necesita crear una base "shadow" temporal en desarrollo,
-- por eso el usuario de la app recibe permisos globales SOLO en este entorno local.
GRANT ALL PRIVILEGES ON *.* TO 'noraweb'@'%';
FLUSH PRIVILEGES;
