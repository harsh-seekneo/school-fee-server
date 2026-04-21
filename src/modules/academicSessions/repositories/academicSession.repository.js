import AcademicSession from '../models/academicSession.model.js';

export async function createAcademicSession(payload) {
  return AcademicSession.create(payload);
}

export async function getAcademicSessionById(academicSessionId) {
  return AcademicSession.findById(academicSessionId);
}

export async function getAcademicSessionByCode(code) {
  return AcademicSession.findOne({ code });
}

export async function getCurrentAcademicSession() {
  return AcademicSession.findOne({ isCurrent: true });
}

export async function updateAcademicSessionById(academicSessionId, payload) {
  return AcademicSession.findByIdAndUpdate(academicSessionId, payload, {
    new: true,
    runValidators: true
  });
}

export async function updateManyAcademicSessions(filter, payload) {
  return AcademicSession.updateMany(filter, payload);
}

export async function getAcademicSessions({ filter, sort, skip, limit }) {
  const [items, total] = await Promise.all([
    AcademicSession.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit),
    AcademicSession.countDocuments(filter)
  ]);

  return { items, total };
}