-- CreateEnum
CREATE TYPE "SectionArea" AS ENUM ('BODY', 'FOOTER');

-- CreateEnum
CREATE TYPE "SectionType" AS ENUM ('HERO', 'TEXT_IMAGE', 'CARDS', 'STEPS', 'CTA', 'DASHBOARD', 'CONTACTS', 'LOGOS', 'RICH_TEXT');

-- CreateEnum
CREATE TYPE "MenuLocation" AS ENUM ('HEADER', 'FOOTER');

-- CreateTable
CREATE TABLE "HomeSection" (
    "id" SERIAL NOT NULL,
    "area" "SectionArea" NOT NULL DEFAULT 'BODY',
    "type" "SectionType" NOT NULL,
    "anchor" TEXT,
    "position" INTEGER NOT NULL,
    "isVisible" BOOLEAN NOT NULL DEFAULT true,
    "labelBn" TEXT,
    "labelEn" TEXT,
    "titleBn" TEXT,
    "titleEn" TEXT,
    "bodyBn" TEXT,
    "bodyEn" TEXT,
    "imageUrl" TEXT,
    "imageUrlEn" TEXT,
    "imageAltBn" TEXT,
    "imageAltEn" TEXT,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HomeSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HomeSectionItem" (
    "id" SERIAL NOT NULL,
    "sectionId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "isVisible" BOOLEAN NOT NULL DEFAULT true,
    "icon" TEXT,
    "imageUrl" TEXT,
    "imageAlt" TEXT,
    "titleBn" TEXT,
    "titleEn" TEXT,
    "bodyBn" TEXT,
    "bodyEn" TEXT,
    "url" TEXT,
    "accent" TEXT,
    "accent2" TEXT,
    "data" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HomeSectionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuItem" (
    "id" SERIAL NOT NULL,
    "location" "MenuLocation" NOT NULL DEFAULT 'HEADER',
    "parentId" INTEGER,
    "position" INTEGER NOT NULL,
    "isVisible" BOOLEAN NOT NULL DEFAULT true,
    "labelBn" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "newTab" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HomeSection_anchor_key" ON "HomeSection"("anchor");

-- CreateIndex
CREATE INDEX "HomeSection_area_position_idx" ON "HomeSection"("area", "position");

-- CreateIndex
CREATE INDEX "HomeSectionItem_sectionId_position_idx" ON "HomeSectionItem"("sectionId", "position");

-- CreateIndex
CREATE INDEX "MenuItem_location_position_idx" ON "MenuItem"("location", "position");

-- CreateIndex
CREATE INDEX "MenuItem_parentId_idx" ON "MenuItem"("parentId");

-- AddForeignKey
ALTER TABLE "HomeSectionItem" ADD CONSTRAINT "HomeSectionItem_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "HomeSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "MenuItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
