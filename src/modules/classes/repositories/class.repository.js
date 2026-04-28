import ClassModel from '../models/class.model.js';

// ✅ Create Class (with optional sections)
export async function createClass(payload) {
  return ClassModel.create(payload);
}

// ✅ Get Class by ID
export async function getClassById(classId) {
  return ClassModel.findById(classId)
    .populate('academicSessionId');
}

// ❌ OLD FUNCTION (remove this)
// name + section based find now invalid

// ✅ Get Class by Session + Name
export async function getClassBySessionName({ academicSessionId, name }) {
  return ClassModel.findOne({
    academicSessionId,
    name
  });
}

// ✅ Get Classes (pagination)
export async function getClasses({ filter, sort, skip, limit }) {
  const [items, total] = await Promise.all([
    ClassModel.find(filter)
      .populate('academicSessionId')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    ClassModel.countDocuments(filter)
  ]);

  return { items, total };
}

// ✅ Update Class (only class-level fields)
export async function updateClassById(classId, payload) {
  return ClassModel.findByIdAndUpdate(classId, payload, {
    new: true,
    runValidators: true
  }).populate('academicSessionId');
}

export async function addSection(classId, sectionPayload) {
  return ClassModel.findByIdAndUpdate(
    classId,
    {
      $push: { sections: sectionPayload }
    },
    { new: true, runValidators: true }
  );
}

export async function updateSection(classId, sectionId, payload) {
  return ClassModel.findOneAndUpdate(
    {
      _id: classId,
      'sections._id': sectionId
    },
    {
      $set: {
        'sections.$.name': payload.name,
        'sections.$.displayOrder': payload.displayOrder,
        'sections.$.isActive': payload.isActive
      }
    },
    { new: true, runValidators: true }
  );
}



export async function removeSection(classId, sectionId) {
  return ClassModel.findByIdAndUpdate(
    classId,
    {
      $pull: {
        sections: { _id: sectionId }
      }
    },
    { new: true }
  );
}


export async function getClassWithSection(classId, sectionId) {
  const cls = await ClassModel.findById(classId);

  if (!cls) return null;

  const section = cls.sections.id(sectionId);

  return {
    class: cls,
    section
  };
}


export async function addSectionSafe(classId, sectionPayload) {
  const cls = await ClassModel.findById(classId);

  const exists = cls.sections.some(
    s => s.name.toLowerCase() === sectionPayload.name.toLowerCase()
  );

  if (exists) {
    throw new Error('Section already exists in this class');
  }

  cls.sections.push(sectionPayload);
  return cls.save();
}