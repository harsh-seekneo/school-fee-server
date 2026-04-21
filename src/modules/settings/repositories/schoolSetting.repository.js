import SchoolSetting from '../models/schoolSetting.model.js';

export async function getSchoolSetting() {
  return SchoolSetting.findOne();
}

export async function createSchoolSetting(payload) {
  return SchoolSetting.create(payload);
}

export async function updateSchoolSettingById(settingId, payload) {
  return SchoolSetting.findByIdAndUpdate(settingId, payload, {
    new: true,
    runValidators: true
  });
}