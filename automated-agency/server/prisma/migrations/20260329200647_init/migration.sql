-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "businessName" TEXT NOT NULL,
    "phoneNumber" TEXT,
    "formattedAddress" TEXT,
    "googleMapsUrl" TEXT,
    "niche" TEXT NOT NULL,
    "websiteUrl" TEXT,
    "hasWebsite" BOOLEAN NOT NULL DEFAULT false,
    "pageLoadTimeMs" INTEGER,
    "hasSsl" BOOLEAN,
    "aiDesignScore" INTEGER,
    "aiFlawAnalysis" TEXT,
    "aiPitchHook" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "notes" TEXT
);
