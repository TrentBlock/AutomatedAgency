// server/index.ts
import express from 'express';
import cors from 'cors';
import axios from 'axios';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'; // <-- New Import
import dotenv from 'dotenv';
import { chromium } from 'playwright';
import { GoogleGenAI } from '@google/genai';
import path from 'path';
import fs from 'fs';

dotenv.config();


const adapter = new PrismaBetterSqlite3({ 
  url: process.env.DATABASE_URL || 'file:./dev.db' 
});
const prisma = new PrismaClient({ adapter });

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const app = express();
app.use(cors());
app.use(express.json());
app.use('/screenshots', express.static(path.join(__dirname, 'screenshots')));

const GOOGLE_API_KEY = process.env.GOOGLE_PLACES_API_KEY;

app.get('/api/leads', async (req, res) => {
  try {
    const leads = await prisma.lead.findMany({
      orderBy: { createdAt: 'desc' }, // Newest first
    });
    res.json(leads);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch leads' });
  }
});


app.post('/api/scrape-google', async (req, res) => {
  const { query } = req.body; // e.g., "HVAC contractors in Tempe, AZ"

  if (!query) {
    return res.status(400).json({ error: 'Search query is required' });
  }

  try {
    // The new Google Places API endpoint
    const url = 'https://places.googleapis.com/v1/places:searchText';
    
    const response = await axios.post(
      url,
      { textQuery: query },
      {
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': GOOGLE_API_KEY,
          // THIS IS CRUCIAL FOR SAVING YOUR $300 CREDITS
          'X-Goog-FieldMask': 'places.displayName,places.nationalPhoneNumber,places.formattedAddress,places.websiteUri,places.primaryType',
        },
      }
    );

    const places = response.data.places || [];
    let savedCount = 0;

    // Loop through the results and save them to your SQLite database
    for (const place of places) {
      // We use upsert so we don't create duplicates if you run the same search twice
      await prisma.lead.create({
        data: {
          businessName: place.displayName?.text || 'Unknown',
          phoneNumber: place.nationalPhoneNumber || null,
          formattedAddress: place.formattedAddress || null,
          googleMapsUrl: null, 
          websiteUrl: place.websiteUri || null,
          hasWebsite: !!place.websiteUri,
          niche: place.primaryType || 'Unknown',
        },
      });
      savedCount++;
    }

    res.json({ 
      success: true, 
      message: `Found and saved ${savedCount} leads to the database.` 
    });

  } catch (error) {
    console.error('Error fetching from Google:', error);
    res.status(500).json({ error: 'Failed to scrape Google Places' });
  }
});

// Add this below your existing routes in server/index.ts

app.post('/api/seed', async (req, res) => {
  const dummyLeads = [
    {
      businessName: 'Tap House',
      phoneNumber: '(480) 555-0101',
      formattedAddress: 'Tempe, AZ',
      websiteUrl: 'https://fourcornerstaphouseaz.com',
      hasWebsite: true,
      niche: 'Food',
    },
    {
      businessName: 'Fries Man',
      phoneNumber: '(480) 555-0102',
      formattedAddress: 'Tempe, AZ',
      websiteUrl: 'https://www.mrfriesman.com/location/peoria-arizona/',
      hasWebsite: true,
      niche: 'Food',
    },
    {
      businessName: 'Desert Heat HVAC',
      phoneNumber: '(480) 555-0103',
      formattedAddress: 'Phoenix, AZ',
      websiteUrl: 'https://collinscomfort.com/city/peoria', // Classic basic DOM test
      hasWebsite: true,
      niche: 'HVAC',
    },
    {
      businessName: 'Old School Plumbers',
      phoneNumber: '(480) 555-0104',
      formattedAddress: 'Scottsdale, AZ',
      websiteUrl: null, // Testing the "no website" scenario
      hasWebsite: false,
      niche: 'Plumber',
    }
  ];

  try {
    let count = 0;
    for (const lead of dummyLeads) {
      await prisma.lead.create({
        data: lead,
      });
      count++;
    }

    res.json({ 
      success: true, 
      message: `Successfully seeded ${count} test leads into SQLite.` 
    });

  } catch (error) {
    console.error('Error seeding database:', error);
    res.status(500).json({ error: 'Failed to seed dummy data' });
  }
});

app.post('/api/run-crawler', async (req, res) => {
  try {
    const leadsToCrawl = await prisma.lead.findMany({
      where: { hasWebsite: true, status: 'NEW', websiteUrl: { not: null } },
      take: 5,
    });

    if (leadsToCrawl.length === 0) return res.json({ message: 'No new websites.' });

    const browser = await chromium.launch({ headless: false });
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    let processedCount = 0;

    // --- HELPER FUNCTION: SCROLL AND SNAP ---
    // This allows us to reuse the screenshot logic for any page we find
    const capturePage = async (url: string, pageType: string, leadId: string) => {
      console.log(`-> Capturing ${pageType} page at ${url}`);
      
      // 1. Initial Load
      await page.goto(url, { waitUntil: 'load', timeout: 45000 });

      console.log(`   Disabling CSS animations for ${leadId}...`);
      await page.addStyleTag({ content: `
        *, *::before, *::after {
          animation-duration: 0.001ms !important;
          animation-iteration-count: 1 !important;
          transition-duration: 0.001ms !important;
          scroll-behavior: auto !important;
          visibility: visible !important;
          opacity: 1 !important;
        }
      `});
      
      // 2. Slow "Passive Heat Up" Scroll
      // We scroll in smaller chunks (250px) and pause longer to trick lazy-loaders
      await page.evaluate(async () => {
        const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
        const totalHeight = document.body.scrollHeight;
        const distance = 250; 
        
        let currentScroll = 0;
        while (currentScroll < totalHeight) {
          window.scrollBy(0, distance);
          currentScroll += distance;
          await delay(250); // Give the images a quarter-second to start loading
        }
        
        // Zip back to top to ensure the Hero section is captured first
        window.scrollTo(0, 0);
        await delay(1000); 
      });
      
      // 3. The "Heavy Asset" Catch
      // Instead of infinite waiting, we wait for networkidle but capped at 10s
      console.log(`   Waiting for heavy media assets to settle...`);
      try {
        await page.waitForLoadState('networkidle', { timeout: 10000 });
      } catch (e) {
        console.log(`   Network didn't go idle, taking best-effort snap.`);
      }
      
      // 4. Final Breadth
      await page.waitForTimeout(2000); 

      const screenshotPath = path.join(__dirname, 'screenshots', `${leadId}-${pageType}.png`);
      await page.screenshot({ 
        path: screenshotPath, 
        fullPage: true,
        animations: 'disabled' // Prevents capturing half-faded elements
      });
    };
    // --- MAIN CRAWLER LOOP ---
    for (const lead of leadsToCrawl) {
      console.log(`\nCrawling Lead: ${lead.businessName}...`);
      await prisma.lead.update({ where: { id: lead.id }, data: { status: 'CRAWLING' } });

      try {
        const startTime = Date.now();
        const baseUrl = new URL(lead.websiteUrl as string).origin;
        
        // 1. Capture the Homepage
        await capturePage(lead.websiteUrl as string, 'homepage', lead.id);
        const loadTimeMs = Date.now() - startTime;

        // 2. Extract EVERY link on the homepage
        const allHrefs = await page.evaluate(() => {
          return Array.from(document.querySelectorAll('a'))
            .map(a => a.href)
            .filter(href => href && href.startsWith('http')); // Ignore mailto:, tel:, etc.
        });

        // 3. Filter for internal links only (don't navigate to their Instagram)
        const uniqueInternalLinks = Array.from(new Set(
          allHrefs.filter(href => href.startsWith(baseUrl))
        ));

        // 4. Smart Regex Searching for Common Pages
        // This looks for "/contact", "/contact-us", "/get-in-touch", etc.
        const contactUrl = uniqueInternalLinks.find(href => /\/(contact|get-in-touch|reach-us)/i.test(href));
        // This looks for "/about", "/about-us", "/our-story", "/team", etc.
        const aboutUrl = uniqueInternalLinks.find(href => /\/(about|our-story|team)/i.test(href));

        // 5. Visit them safely if they exist
        if (contactUrl) {
           try { await capturePage(contactUrl, 'contact', lead.id); } 
           catch (e) { console.log(`   x Failed to capture Contact page.`); }
        }
        
        if (aboutUrl) {
           try { await capturePage(aboutUrl, 'about', lead.id); } 
           catch (e) { console.log(`   x Failed to capture About page.`); }
        }

        // 6. Update database with success
        await prisma.lead.update({
          where: { id: lead.id },
          data: {
            pageLoadTimeMs: loadTimeMs,
            hasSsl: lead.websiteUrl?.startsWith('https'),
            status: 'ANALYZED',
          }
        });

        processedCount++;
      } catch (error) {
        console.error(`Failed to crawl ${lead.websiteUrl}:`, error);
        await prisma.lead.update({
          where: { id: lead.id },
          data: { status: 'REJECTED', notes: 'Crawler failed or timed out.' }
        });
      }
    }

    await browser.close();
    res.json({ success: true, message: `Crawled ${processedCount} sites and found subpages.` });

  } catch (error) {
    console.error('Crawler Error:', error);
    res.status(500).json({ error: 'Crawler failed to run' });
  }
});

app.post('/api/analyze-leads', async (req, res) => {
  try {
    const leadsToAnalyze = await prisma.lead.findMany({
      where: { status: 'ANALYZED' },
      take: 5,
    });

    if (leadsToAnalyze.length === 0) {
      return res.json({ message: 'No crawled websites ready for AI analysis.' });
    }

    let processedCount = 0;

    for (const lead of leadsToAnalyze) {
      console.log(`\n🤖 AI Analyzing: ${lead.businessName}...`);
      
      // 1. Check for all possible page screenshots
      const possiblePages = ['homepage', 'about', 'contact'];
      const imageParts = [];
      const pagesFound = [];

      for (const page of possiblePages) {
        const screenshotPath = path.join(__dirname, 'screenshots', `${lead.id}-${page}.png`);
        if (fs.existsSync(screenshotPath)) {
          const imageBuffer = fs.readFileSync(screenshotPath);
          imageParts.push({
            inlineData: {
              data: imageBuffer.toString('base64'),
              mimeType: 'image/png',
            }
          });
          pagesFound.push(page);
        }
      }

      if (imageParts.length === 0) {
        console.log(`   x No screenshots found for ${lead.businessName}. Skipping.`);
        continue;
      }

      console.log(`   Found screenshots for: ${pagesFound.join(', ')}`);

      try {
        // 2. The "Big Fish" Prompt
        const prompt = `
          You are an expert web agency owner evaluating a prospect. Review the attached screenshots representing the ${pagesFound.join(', ')} pages of this ${lead.niche} business (${lead.businessName}).
          
          IGNORE minor issues like slight padding errors or font choices. I only want to target businesses that need a COMPLETE site overhaul. 
          Look for catastrophic, structural flaws: deeply outdated 2010s layouts, zero mobile responsiveness, unreadable text blocks, missing/broken lead capture forms, or a complete lack of modern UI/UX trust signals.
          
          Provide a highly personalized, two-sentence cold-email hook pointing out their biggest structural flaw and offering to build a lightning-fast modern replacement.

          Return the result STRICTLY as a JSON object with this exact structure:
          {
            "aiDesignScore": <number 1-10. GRADING RUBRIC: 1-4 = A complete disaster, urgently needs a rebuild (Our ideal target). 5-6 = Outdated and clunky, a solid prospect. 7-10 = A modern, functional site with only minor flaws (Ignore these, do not nitpick).>,
            "aiFlawAnalysis": "<string containing 3 bullet points (NOT AN ARRAY JUST A STRING) of MAJOR structural/conversion flaws found across the provided pages. If the site is a 7-10, just note that the core structure is fine.>",
            "aiPitchHook": "<string containing the 2-sentence cold email intro>"
          }
        `;

        // 3. Call Gemini with the text prompt AND the array of images
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: [
            { text: prompt },
            ...imageParts // This elegantly injects all found screenshots into the payload
          ],
          config: {
            responseMimeType: "application/json",
          }
        });

        const responseText = response.text;
        
        if (!responseText) {
            throw new Error("AI returned an empty response.");
        }

        const aiData = JSON.parse(responseText);

        await prisma.lead.update({
          where: { id: lead.id },
          data: {
            aiDesignScore: aiData.aiDesignScore,
            aiFlawAnalysis: aiData.aiFlawAnalysis,
            aiPitchHook: aiData.aiPitchHook,
            status: 'ANALYZED', 
          }
        });

        console.log(`   ✓ Analysis complete. Score: ${aiData.aiDesignScore}/10`);
        processedCount++;

      } catch (error) {
        console.error(`Failed to analyze ${lead.businessName}:`, error);
      }
    }

    res.json({ 
      success: true, 
      message: `Successfully generated AI pitches for ${processedCount} leads.` 
    });

  } catch (error) {
    console.error('AI Analysis Error:', error);
    res.status(500).json({ error: 'Failed to run AI analysis' });
  }
});

app.delete('/api/reset', async (req, res) => {
  try {
    // deleteMany with an empty object {} means "delete everything"
    const deletedLeads = await prisma.lead.deleteMany({});

    res.json({ 
      success: true, 
      message: `Database reset complete. Wiped ${deletedLeads.count} leads.` 
    });

  } catch (error) {
    console.error('Error resetting database:', error);
    res.status(500).json({ error: 'Failed to clear the database' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Automated Agency backend running on http://localhost:${PORT}`);
});