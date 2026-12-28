-- CreateEnum
CREATE TYPE "Category" AS ENUM ('cleaning', 'technical', 'shifting', 'pest', 'build', 'rental', 'events');

-- CreateTable
CREATE TABLE "Admin" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Admin',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Admin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalleryItem" (
    "id" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "serviceId" TEXT,
    "titleEn" TEXT NOT NULL,
    "titleTa" TEXT,
    "location" TEXT,
    "beforeKey" TEXT NOT NULL,
    "afterKey" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GalleryItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Admin_email_key" ON "Admin"("email");

-- CreateIndex
CREATE INDEX "GalleryItem_published_category_sortOrder_idx" ON "GalleryItem"("published", "category", "sortOrder");

-- CreateIndex
CREATE INDEX "GalleryItem_featured_sortOrder_idx" ON "GalleryItem"("featured", "sortOrder");
