/* eslint-disable no-console */
/**
 * Seed script — Akshara Public School
 * Data source: Akshara-School-Data-Sheet1-1.csv
 *
 * What gets seeded:
 *  1. Roles         (ADMIN, ACCOUNTANT, STAFF)
 *  2. Users         (admin, accountant, staff)
 *  3. Academic Session  (2025-2026 — from CSV batch year 25-26)
 *  4. Classes       (derived from CSV — Nursery, LKG, UKG, 1..10)
 *  5. Students      (all 870 rows from CSV — real data)
 *  6. School Settings
 *
 * NOT seeded (no data in CSV):
 *  - Fee Components, Fee Structures, Assignments, Payments, Discounts
 *
 * StudentId format: {CLASS_PREFIX}-{001}
 *   e.g.  NUR-001, LKG-001, UKG-001, C01-001 ... C10-001
 *
 * Run:
 *   node scripts/seed.js           ← upsert only
 *   node scripts/seed.js --drop    ← drop all then seed
 */

import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __dirname = dirname(fileURLToPath(import.meta.url));

import connectDb from "../src/config/db.js";
import User from "../src/modules/users/models/user.model.js";
import Role from "../src/modules/roles/models/role.model.js";
import AcademicSession from "../src/modules/academicSessions/models/academicSession.model.js";
import ClassModel from "../src/modules/classes/models/class.model.js";
import Student from "../src/modules/students/models/student.model.js";
import SchoolSetting from "../src/modules/settings/models/schoolSetting.model.js";
import { permissions } from "../src/common/constants/permission.constants.js";

// ─── CLI flags ────────────────────────────────────────────────────
const shouldDrop = process.argv.includes("--drop");

// ─── Seed credentials ─────────────────────────────────────────────
const seedMeta = {
  adminPassword: "Admin@12345",
  accountantPassword: "Accountant@12345",
  staffPassword: "Staff@12345",
};

// ─────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────
function ensureNonProduction() {
  const dbUri = process.env.MONGODB_URI || "";
  const nodeEnv = process.env.NODE_ENV || "development";
  const looksLikeProd =
    nodeEnv === "production" ||
    /prod/i.test(dbUri) ||
    /mongodb\+srv/i.test(dbUri);

  if (looksLikeProd && !process.env.ALLOW_SEED_IN_PRODUCTION) {
    throw new Error(
      "Seeding blocked: production-like environment detected. " +
        "Set ALLOW_SEED_IN_PRODUCTION=true only if intentional."
    );
  }
}

/**
 * Fix phone numbers exported from Excel as scientific notation
 * e.g. "9.900981477e+09" → "9900981477"
 * Missing/zero → ""
 */
function fixPhone(raw) {
  if (!raw || String(raw).trim() === "" || String(raw).trim() === "0") return "";
  const s = String(raw).trim();
  try {
    const n = Math.round(parseFloat(s));
    if (!isNaN(n) && n > 0) {
      const digits = String(n);
      return digits.length >= 10 ? digits.slice(-10) : digits;
    }
  } catch (_) {}
  const clean = s.replace(/[\s\-]/g, "");
  return clean.length >= 10 ? clean.slice(-10) : clean;
}

/**
 * Parse dates: DD-MM-YYYY / DD/MM/YYYY / typos like DD/0MM/YYYY
 */
function parseDate(raw) {
  if (!raw || String(raw).trim() === "") return null;
  const s = String(raw).trim();

  // DD-MM-YYYY or DD/MM/YYYY
  const m = s.match(/^(\d{1,2})[-\/]0*(\d{1,2})[-\/](\d{4})$/);
  if (m) {
    const d = new Date(`${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`);
    if (!isNaN(d)) return d;
  }

  const d = new Date(s);
  return isNaN(d) ? null : d;
}

// ─────────────────────────────────────────────────────────────────
// CSV PARSER (no external dependency)
// ─────────────────────────────────────────────────────────────────
function parseCSV(filePath) {
  const raw = readFileSync(resolve(__dirname, filePath), "utf-8");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim() !== "");
  const headers = lines[0].split(",").map((h) => h.trim());

  return lines.slice(1).map((line) => {
    const cols = [];
    let inQuote = false;
    let cur = "";
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuote = !inQuote;
      } else if (ch === "," && !inQuote) {
        cols.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());

    const obj = {};
    headers.forEach((h, i) => { obj[h] = cols[i] ?? ""; });
    return obj;
  });
}

// ─────────────────────────────────────────────────────────────────
// CLASS ORDER + STUDENT ID PREFIX
// ─────────────────────────────────────────────────────────────────
const CLASS_ORDER = [
  "Nursery", "LKG", "UKG",
  "1", "2", "3", "4", "5",
  "6", "7", "8", "9", "10",
];

const CLASS_PREFIX = {
  Nursery: "NUR",
  LKG: "LKG",
  UKG: "UKG",
  "1": "C01", "2": "C02", "3": "C03", "4": "C04",  "5": "C05",
  "6": "C06", "7": "C07", "8": "C08", "9": "C09", "10": "C10",
};

// ─────────────────────────────────────────────────────────────────
// RESET  — only seeded collections
// ─────────────────────────────────────────────────────────────────
async function resetCollections() {
  const collections = [
    Student,
    ClassModel,
    AcademicSession,
    User,
    Role,
    SchoolSetting,
  ];
  for (const model of collections) {
    await model.deleteMany({});
  }
  console.log("🗑  Collections cleared");
}

// ─────────────────────────────────────────────────────────────────
// 1. ROLES
// ─────────────────────────────────────────────────────────────────
async function seedRoles() {
  const roleDocs = [
    {
      name: "ADMIN",
      permissions: ["*"],
      isActive: true,
    },
    {
      name: "ACCOUNTANT",
      permissions: [
        permissions.students.read,
        permissions.classes.read,
        permissions.academicSessions.read,
        permissions.feeComponents.read,
        permissions.feeStructures.read,
        permissions.payments.create,
        permissions.payments.read,
        permissions.payments.reverse,
        permissions.reports.read,
        permissions.settings.read,
      ],
      isActive: true,
    },
    {
      name: "STAFF",
      permissions: [permissions.students.read, permissions.reports.read],
      isActive: true,
    },
  ];

  const result = {};
  for (const role of roleDocs) {
    const doc = await Role.findOneAndUpdate(
      { name: role.name },
      { $set: role },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    result[role.name] = doc;
  }
  return result;
}

// ─────────────────────────────────────────────────────────────────
// 2. USERS
// ─────────────────────────────────────────────────────────────────
async function seedUsers(roles) {
  const users = [
    {
      fullName: "Admin User",
      email: "admin@akshara.edu.in",
      phone: "9999999991",
      password: seedMeta.adminPassword,
      roleId: roles.ADMIN._id,
    },
    {
      fullName: "Accounts Manager",
      email: "accountant@akshara.edu.in",
      phone: "9999999992",
      password: seedMeta.accountantPassword,
      roleId: roles.ACCOUNTANT._id,
    },
    {
      fullName: "School Staff",
      email: "staff@akshara.edu.in",
      phone: "9999999993",
      password: seedMeta.staffPassword,
      roleId: roles.STAFF._id,
    },
  ];

  const result = {};
  for (const item of users) {
    const passwordHash = await bcrypt.hash(item.password, 12);
    const doc = await User.findOneAndUpdate(
      { email: item.email },
      {
        $set: {
          fullName: item.fullName,
          email: item.email,
          phone: item.phone,
          passwordHash,
          roleId: item.roleId,
          isActive: true,
          lastLoginAt: null,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    result[item.email] = doc;
  }
  return result;
}

// ─────────────────────────────────────────────────────────────────
// 3. ACADEMIC SESSION — hardcoded 2025-2026 (CSV batch: 25-26)
// ─────────────────────────────────────────────────────────────────
async function seedAcademicSession() {
  const doc = await AcademicSession.findOneAndUpdate(
    { code: "AY20252026" },
    {
      $set: {
        name: "2025-2026",
        code: "AY20252026",
        startDate: new Date("2025-06-01"),
        endDate: new Date("2026-03-31"),
        isCurrent: true,
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return doc;
}

// ─────────────────────────────────────────────────────────────────
// 4. CLASSES — derived from CSV
// ─────────────────────────────────────────────────────────────────
async function seedClasses(currentSessionId, csvRows) {
  // Unique classes present in CSV
  const csvClasses = new Set(csvRows.map((r) => String(r["Class"]).trim()));
  const orderedClasses = CLASS_ORDER.filter((c) => csvClasses.has(c));

  const docs = [];

  for (let i = 0; i < orderedClasses.length; i++) {
    const rawClass = orderedClasses[i];

    // Unique sections for this class from CSV
    const sections = [
      ...new Set(
        csvRows
          .filter((r) => String(r["Class"]).trim() === rawClass)
          .map((r) => String(r["Section"]).trim())
          .filter(Boolean)
      ),
    ].sort();

    const sectionDocs = sections.map((sec, idx) => ({
      name: sec,
      displayOrder: idx + 1,
      isActive: true,
    }));

    // "Class 9" for numeric, "UKG" / "LKG" / "Nursery" as-is
    const displayName = /^\d+$/.test(rawClass) ? `Class ${rawClass}` : rawClass;

    const doc = await ClassModel.findOneAndUpdate(
      { name: displayName, academicSessionId: currentSessionId },
      {
        $set: {
          name: displayName,
          sections: sectionDocs,
          displayOrder: i + 1,
          academicSessionId: currentSessionId,
          isActive: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    doc._rawClassName = rawClass; // for student lookup
    docs.push(doc);
  }

  return docs;
}

// ─────────────────────────────────────────────────────────────────
// 5. STUDENTS — real data from CSV
// ─────────────────────────────────────────────────────────────────
async function seedStudents(currentSession, classDocs, csvRows) {
  // Sort by CLASS_ORDER so studentIds are sequential per class
  const sorted = [...csvRows].sort((a, b) => {
    const ai = CLASS_ORDER.indexOf(String(a["Class"]).trim());
    const bi = CLASS_ORDER.indexOf(String(b["Class"]).trim());
    return ai - bi;
  });

  // Per-class sequential counters
  const counters = {};
  CLASS_ORDER.forEach((c) => { counters[c] = 1; });

  // rawClassName → classDoc map
  const classMap = {};
  classDocs.forEach((doc) => { classMap[doc._rawClassName] = doc; });

  const students = [];
  let skipped = 0;

  for (const row of sorted) {
    const rawClass = String(row["Class"]).trim();
    const classDoc = classMap[rawClass];

    if (!classDoc) {
      console.warn(`⚠ Unknown class "${rawClass}" — skipping: ${row["Student Full Name"]}`);
      skipped++;
      continue;
    }

    const fullName = String(row["Student Full Name"]).trim();
    if (!fullName) { skipped++; continue; }

    // StudentId: NUR-001, C09-045 ...
    const prefix = CLASS_PREFIX[rawClass] || "STU";
    const studentId = `${prefix}-${String(counters[rawClass]).padStart(3, "0")}`;
    counters[rawClass]++;

    const sectionName = String(row["Section"]).trim() || "A";
    const genderRaw   = String(row["Gender"]).trim().toLowerCase();
    const gender      = genderRaw === "female" ? "FEMALE" : "MALE";
    const dob         = parseDate(row["Date of Birth"]);
    const admissionDate = parseDate(row["Admission Date"]) || new Date(currentSession.startDate);
    const parentContact  = fixPhone(row["Parent Contact"]);
    const motherContact  = fixPhone(row["Mother Contact"]);
    const transportOpted = String(row["Transport Opted"]).trim().toLowerCase() === "yes";
    const transportRouteCode = transportOpted
      ? String(row["Transport Route Code"]).trim()
      : "";
    const rawBalance = String(row["Last Year Balance"]).trim();
const lastYearBalance = parseFloat(rawBalance) || 0;
const feeStatus = lastYearBalance > 0 ? "PENDING" : "PAID";

    

    const doc = await Student.findOneAndUpdate(
      { studentId },
      {
        $set: {
          studentId,
          rollNumber: String(counters[rawClass] - 1),
          fullName,
          gender,
          dateOfBirth: dob,
          feeStatus, 
          admissionDate,
          academicSessionId: currentSession._id,
          classId: classDoc._id,
          className: classDoc.name,
          section: sectionName,
          batchYear: 2025,
          transportOpted,
          transportRouteCode,
          lastYearBalance,
          profileStatus: "ACTIVE",
          parentName:    String(row["Parent/Guardian Name"]).trim(),
          motherName:    String(row["Mother Name"]).trim(),
          parentContact,
          motherContact,
          addressLine:   String(row["Address"]).trim(),
          city:          String(row["City"]).trim(),
          state:         String(row["State"]).trim(),
          postalCode:    String(row["Postal Code"]).trim(),
          isActive: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    students.push(doc);
  }

  if (skipped > 0) console.warn(`⚠  Skipped ${skipped} rows`);
  return students;
}

// ─────────────────────────────────────────────────────────────────
// 6. SCHOOL SETTINGS
// ─────────────────────────────────────────────────────────────────
async function seedSchoolSettings() {
  return SchoolSetting.findOneAndUpdate(
    { schoolCode: "APS001" },
    {
      $set: {
        schoolName: "Akshara Public School",
        schoolCode: "APS001",
        logoUrl: "",
        contactEmail: "accounts@akshara.edu.in",
        contactPhone: "9876543210",
        address: "Shorapur, Yadgir District, Karnataka - 585224",
        currency: "INR",
        timezone: "Asia/Kolkata",
        receiptPrefix: "APS-RCPT",
        permissions: [
          {
            role: "ADMIN",
            access: {
              feeStructure: "full",
              studentManagement: "full",
              feeCollection: "full",
              reports: "full",
            },
          },
          {
            role: "ACCOUNTANT",
            access: {
              feeStructure: "none",
              studentManagement: "full",
              feeCollection: "full",
              reports: "view",
            },
          },
          {
            role: "STAFF",
            access: {
              feeStructure: "none",
              studentManagement: "view",
              feeCollection: "none",
              reports: "view",
            },
          },
        ],
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

// ─────────────────────────────────────────────────────────────────
// MAIN
// ─────────────────────────────────────────────────────────────────
async function seed() {
  ensureNonProduction();
  await connectDb();

  if (shouldDrop) {
    console.log("⚠  Dropping collections...");
    await resetCollections();
  }

  console.log("\n🌱 Starting seed — Akshara Public School\n");

  // Load CSV
  const csvRows = parseCSV("../Akshara-School-Data-Sheet1.csv");
  console.log(`📄 CSV loaded: ${csvRows.length} student rows`);

  const roles = await seedRoles();
  console.log("✔ Roles (3)");

  await seedUsers(roles);
  console.log("✔ Users (3)");

  const currentSession = await seedAcademicSession();
  console.log(`✔ Academic Session — ${currentSession.name}`);

  const classDocs = await seedClasses(currentSession._id, csvRows);
  console.log(`✔ Classes (${classDocs.length}): ${classDocs.map((c) => c.name).join(", ")}`);

  const students = await seedStudents(currentSession, classDocs, csvRows);
  console.log(`✔ Students (${students.length})`);

  await seedSchoolSettings();
  console.log("✔ School Settings");

  console.log("\n✅ Seeding completed\n");
  console.table({
    roles:            await Role.countDocuments(),
    users:            await User.countDocuments(),
    academicSessions: await AcademicSession.countDocuments(),
    classes:          await ClassModel.countDocuments(),
    students:         await Student.countDocuments(),
    schoolSettings:   await SchoolSetting.countDocuments(),
  });

  console.log("\n🔐 Login credentials");
  console.table([
    { email: "admin@akshara.edu.in",      password: seedMeta.adminPassword,      role: "ADMIN" },
    { email: "accountant@akshara.edu.in", password: seedMeta.accountantPassword, role: "ACCOUNTANT" },
    { email: "staff@akshara.edu.in",      password: seedMeta.staffPassword,      role: "STAFF" },
  ]);

  await mongoose.connection.close();
  process.exit(0);
}

seed().catch(async (err) => {
  console.error("\n❌ Seeding failed:", err);
  await mongoose.connection.close();
  process.exit(1);
});
