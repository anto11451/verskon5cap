import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";

interface UserData {
  email: string;
  name: string;
  gender: string;
  planAssigned: string;
  calorieTarget: number;
  proteinTarget: number;
  carbsTarget: number;
  fatsTarget: number;
  workoutSchedule: string;
  programStartDate: string;
  programEndDate: string;
  nextSession: string;
  startingWeight: number;
  currentWeight: number;
  goalWeight: number;
  currentStreak: number;
}

const demoUsers: (UserData & { password: string })[] = [
  {
    email: "demo@capsfitness.com",
    password: "demo123",
    name: "Demo User",
    gender: "male",
    planAssigned: "Push Pull Legs",
    calorieTarget: 2800,
    proteinTarget: 200,
    carbsTarget: 300,
    fatsTarget: 80,
    workoutSchedule: "Monday, Tuesday, Wednesday, Thursday, Friday, Saturday",
    programStartDate: "2025-01-01",
    programEndDate: "2025-06-30",
    nextSession: "Push Day - Chest & Shoulders",
    startingWeight: 85,
    currentWeight: 82,
    goalWeight: 75,
    currentStreak: 12,
  },
  {
    email: "alex@example.com",
    password: "alex123",
    name: "Alex Runner",
    gender: "female",
    planAssigned: "Hybrid Athlete",
    calorieTarget: 2500,
    proteinTarget: 180,
    carbsTarget: 280,
    fatsTarget: 70,
    workoutSchedule: "Monday, Wednesday, Friday, Saturday",
    programStartDate: "2025-02-01",
    programEndDate: "2025-07-31",
    nextSession: "Cardio & Core",
    startingWeight: 70,
    currentWeight: 68,
    goalWeight: 62,
    currentStreak: 7,
  },
];

async function authenticateWithGoogleSheets(email: string, password: string): Promise<UserData | null> {
  const apiUrl = process.env.GOOGLE_SHEETS_API_URL;
  const apiSecret = process.env.GOOGLE_SHEETS_API_SECRET;

  if (!apiUrl || !apiSecret) {
    console.log("Google Sheets API not configured, using demo accounts");
    return null;
  }

  try {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        _secret: apiSecret,
        action: "login",
        email: email,
        password: password,
      }),
    });

    if (!response.ok) {
      console.error("Google Sheets API error:", response.statusText);
      return null;
    }

    const result = await response.json();
    
    if (result.success && result.user) {
      return {
        email: result.user.email || email,
        name: result.user.name || "Member",
        gender: result.user.gender || "male",
        planAssigned: result.user.planAssigned || result.user.plan || "No Plan Assigned",
        calorieTarget: Number(result.user.calorieTarget) || 2000,
        proteinTarget: Number(result.user.proteinTarget) || 150,
        carbsTarget: Number(result.user.carbsTarget) || 250,
        fatsTarget: Number(result.user.fatsTarget) || 65,
        workoutSchedule: result.user.workoutSchedule || "",
        programStartDate: result.user.programStartDate || "",
        programEndDate: result.user.programEndDate || "",
        nextSession: result.user.nextSession || "",
        startingWeight: Number(result.user.startingWeight) || 0,
        currentWeight: Number(result.user.currentWeight) || 0,
        goalWeight: Number(result.user.goalWeight) || 0,
        currentStreak: Number(result.user.currentStreak) || 0,
      };
    }
    
    return null;
  } catch (error) {
    console.error("Error authenticating with Google Sheets:", error);
    return null;
  }
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({ 
          success: false, 
          error: "Email and password are required" 
        });
      }

      let userData = await authenticateWithGoogleSheets(email, password);

      if (!userData) {
        const demoUser = demoUsers.find(
          (u) => u.email.toLowerCase() === email.toLowerCase() && u.password === password
        );

        if (demoUser) {
          const { password: _, ...userWithoutPassword } = demoUser;
          userData = userWithoutPassword;
        }
      }

      if (userData) {
        res.json({ 
          success: true, 
          user: userData 
        });
      } else {
        res.status(401).json({ 
          success: false, 
          error: "Invalid email or password" 
        });
      }
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ 
        success: false, 
        error: "An error occurred during login" 
      });
    }
  });

  app.get("/api/user/data", async (req, res) => {
    try {
      const email = req.query.email as string;
      
      if (!email) {
        return res.status(400).json({ 
          success: false, 
          error: "Email is required" 
        });
      }

      const apiUrl = process.env.GOOGLE_SHEETS_API_URL;
      const apiSecret = process.env.GOOGLE_SHEETS_API_SECRET;

      if (apiUrl && apiSecret) {
        try {
          const response = await fetch(apiUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              _secret: apiSecret,
              action: "getUserData",
              email: email,
            }),
          });

          if (response.ok) {
            const result = await response.json();
            if (result.success && result.data) {
              return res.json({ success: true, data: result.data });
            }
          }
        } catch (error) {
          console.error("Error fetching from Google Sheets:", error);
        }
      }

      const demoUser = demoUsers.find(
        (u) => u.email.toLowerCase() === email.toLowerCase()
      );

      if (demoUser) {
        const { password: _, ...userWithoutPassword } = demoUser;
        return res.json({ success: true, data: userWithoutPassword });
      }

      res.status(404).json({ 
        success: false, 
        error: "User not found" 
      });
    } catch (error) {
      console.error("Error fetching user data:", error);
      res.status(500).json({ 
        success: false, 
        error: "An error occurred fetching user data" 
      });
    }
  });

  app.post("/api/submit-intake", async (req, res) => {
    try {
      const formData = req.body;
      
      const apiUrl = process.env.GOOGLE_SHEETS_API_URL;
      const apiSecret = process.env.GOOGLE_SHEETS_API_SECRET;

      if (!apiUrl || !apiSecret) {
        console.log("Google Sheets API not configured, intake form submission simulated");
        return res.json({ 
          success: true, 
          message: "Intake submitted successfully (demo mode)",
          data: formData 
        });
      }

      const payload = {
        _secret: apiSecret,
        formId: "cap_form_v1",
        ...formData,
      };

      const response = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Google Sheets API error: ${response.statusText}`);
      }

      const result = await response.json();
      
      res.json({ 
        success: true, 
        message: "Intake submitted successfully",
        data: result 
      });
    } catch (error) {
      console.error("Error submitting to Google Sheets:", error);
      res.status(500).json({ 
        success: false, 
        error: error instanceof Error ? error.message : "Unknown error" 
      });
    }
  });

  return httpServer;
}
