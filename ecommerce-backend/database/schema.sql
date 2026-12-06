-- Reference SQL schema for phpMyAdmin / XAMPP MySQL
-- Database: ecommerce_db

CREATE DATABASE IF NOT EXISTS `ecommerce_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `ecommerce_db`;

-- Note: Running `npm run db:migrate` inside ecommerce-backend will safely
-- create all tables, indexes, and foreign keys via Sequelize and import
-- existing records from database.sqlite without dropping data.
