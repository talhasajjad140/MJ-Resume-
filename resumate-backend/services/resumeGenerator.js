/**
 * Resume generation. Uses NVIDIA NIM. Set NVIDIA_API_KEY in .env.
 *
 * generateResume(profileData, jobDescription, originalJobTitle)
 *   → { resumeData, ... }
 *   throws Error with .statusCode
 */

function generateResume(profileData, jobDescription, originalJobTitle = null, context = {}) {
  const { generateResume: nvidia } = require('./resumeGen/nvidiaRunner');
  return nvidia(profileData, jobDescription, originalJobTitle, context);
}

module.exports = { generateResume };
