import { StatusCodes } from 'http-status-codes';

import asyncHandler from '../../../common/utils/asyncHandler.js';
import { sendSuccess } from '../../../common/utils/apiResponse.js';

import {
  getSchoolSettingDetail,
  upsertSchoolSetting
} from '../services/schoolSetting.service.js';

export const getSchoolSettingHandler = asyncHandler(async (req, res) => {
  const setting = await getSchoolSettingDetail();

  return sendSuccess(res, setting, 'School setting fetched successfully');
});

export const upsertSchoolSettingHandler = asyncHandler(async (req, res) => {
  const setting = await upsertSchoolSetting(req.body);

  return sendSuccess(
    res,
    setting,
    'School setting saved successfully',
    StatusCodes.OK
  );
});