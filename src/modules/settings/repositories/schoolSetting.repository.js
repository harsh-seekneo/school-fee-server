import SchoolSetting from '../models/schoolSetting.model.js';


// ==========================
// 🔍 GET SCHOOL SETTING
// ==========================
export async function getSchoolSetting() {
  try {
    return await SchoolSetting.findOne();
  } catch (err) {
    console.error("DB ERROR (GET):", err);
    throw err;
  }
}


// ==========================
// ➕ CREATE SCHOOL SETTING
// ==========================
export async function createSchoolSetting(data) {
  try {
    console.log("📦 CREATE PAYLOAD:", data);
    return await SchoolSetting.create(data);
  } catch (err) {
    console.error("DB ERROR (CREATE):", err);
    throw err;
  }
}

// ==========================
// ✏️ UPDATE SCHOOL SETTING BY ID
// ==========================
export async function updateSchoolSettingById(id, data) {
  try {
    console.log("📦 UPDATE PAYLOAD:", id, data);

    return await SchoolSetting.findByIdAndUpdate(id, data, {
      new: true,
      runValidators: true,
      returnDocument: "after",
    });
  } catch (err) {
    console.error("DB ERROR (UPDATE):", err);
    throw err;
  }
}