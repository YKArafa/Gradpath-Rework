/**
 * Centralized API Client for GradPath Backend (/api/v1)
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

async function request(endpoint, options = {}) {
  const token = localStorage.getItem('gradpath_token');
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return null;
  }

  const rawText = await response.text();
  const contentType = response.headers.get('content-type');
  const isJson = contentType && contentType.includes('application/json') && rawText.trim().length > 0;
  let data = null;
  if (isJson) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = rawText;
    }
  } else if (rawText.length > 0) {
    data = rawText;
  }

  if (!response.ok) {
    const errorMsg = (data && typeof data === 'object' && (data.detail || data.message)) || (typeof data === 'string' && data) || response.statusText || 'Request failed';
    const error = new Error(typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg));
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export const api = {
  // Authentication
  auth: {
    async login(email, password) {
      const data = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (data.access_token) {
        localStorage.setItem('gradpath_token', data.access_token);
        localStorage.setItem('gradpath_user', JSON.stringify(data.user));
      }
      return data;
    },

    async register({ email, password, role = 'student', name = '', institution_name = '', institution_id = null, degree_id = null, semester_of_enrollment = null }) {
      return request('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          role,
          name: name || undefined,
          institution_id: institution_id ? Number(institution_id) : undefined,
          institution_name: institution_name || undefined,
          degree_id: degree_id ? Number(degree_id) : undefined,
          semester_of_enrollment: semester_of_enrollment || undefined,
        }),
      });
    },

    async getMe() {
      return request('/auth/me');
    },

    logout() {
      localStorage.removeItem('gradpath_token');
      localStorage.removeItem('gradpath_user');
    },
  },

  // Institutes (CRUD)
  institutes: {
    async list(skip = 0, limit = 100) {
      return request(`/institutes?skip=${skip}&limit=${limit}`);
    },
    async get(id) {
      return request(`/institutes/${id}`);
    },
    async create(payload) {
      return request('/institutes', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async update(id, payload) {
      return request(`/institutes/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    async updateGeneralCourses(id, generalCourses) {
      return request(`/institutes/${id}/general-courses`, {
        method: 'PUT',
        body: JSON.stringify(generalCourses),
      });
    },
    async delete(id) {
      return request(`/institutes/${id}`, {
        method: 'DELETE',
      });
    },
  },

  // Courses (CRUD)
  courses: {
    async list(skip = 0, limit = 200, search = '') {
      const searchParam = search ? `&search=${encodeURIComponent(search)}` : '';
      return request(`/courses?skip=${skip}&limit=${limit}${searchParam}`);
    },
    async get(id) {
      return request(`/courses/${id}`);
    },
    async getByCode(code) {
      return request(`/courses/code/${encodeURIComponent(code)}`);
    },
    async create(payload) {
      return request('/courses', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async update(id, payload) {
      return request(`/courses/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    async updatePrerequisites(id, prerequisites) {
      return request(`/courses/${id}/prerequisites`, {
        method: 'PUT',
        body: JSON.stringify(prerequisites),
      });
    },
    async delete(id) {
      return request(`/courses/${id}`, {
        method: 'DELETE',
      });
    },
  },

  // Degrees (CRUD)
  degrees: {
    async list(instituteId = null, skip = 0, limit = 100) {
      const q = instituteId ? `&institute_id=${instituteId}` : '';
      return request(`/degrees?skip=${skip}&limit=${limit}${q}`);
    },
    async get(degreeId) {
      return request(`/degrees/${degreeId}`);
    },
    async create(payload) {
      return request('/degrees', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async update(degreeId, payload) {
      return request(`/degrees/${degreeId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    async updateCourses(degreeId, courses) {
      return request(`/degrees/${degreeId}/courses`, {
        method: 'PUT',
        body: JSON.stringify(courses),
      });
    },
    async updateMajors(degreeId, majors) {
      return request(`/degrees/${degreeId}/majors`, {
        method: 'PUT',
        body: JSON.stringify(majors),
      });
    },
    async delete(degreeId) {
      return request(`/degrees/${degreeId}`, {
        method: 'DELETE',
      });
    },
  },

  // Majors (CRUD)
  majors: {
    async list(degreeId = null, skip = 0, limit = 100) {
      const q = degreeId ? `&degree_id=${degreeId}` : '';
      return request(`/majors?skip=${skip}&limit=${limit}${q}`);
    },
    async get(majorId) {
      return request(`/majors/${majorId}`);
    },
    async create(payload) {
      return request('/majors', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async update(majorId, payload) {
      return request(`/majors/${majorId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    async updateCourses(majorId, courses) {
      return request(`/majors/${majorId}/courses`, {
        method: 'PUT',
        body: JSON.stringify(courses),
      });
    },
    async delete(majorId) {
      return request(`/majors/${majorId}`, {
        method: 'DELETE',
      });
    },
  },

  // Students (CRUD + Path analysis)
  students: {
    async getPreferenceEnums() {
      return request('/students/preferences/enums');
    },

    async list(skip = 0, limit = 100, instituteId = null, degreeId = null, majorId = null) {
      let q = `/students?skip=${skip}&limit=${limit}`;
      if (instituteId) q += `&institution_id=${instituteId}`;
      if (degreeId) q += `&degree_id=${degreeId}`;
      if (majorId) q += `&major_id=${majorId}`;
      return request(q);
    },

    async get(studentId) {
      return request(`/students/${studentId}`);
    },

    async create(payload) {
      return request('/students', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async update(studentId, payload) {
      return request(`/students/${studentId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    async delete(studentId) {
      return request(`/students/${studentId}`, {
        method: 'DELETE',
      });
    },

    async getRecommendations(studentId, includeSummer = true, mode = 'general') {
      return request(
        `/students/${studentId}/recommendations?include_summer=${includeSummer}&mode=${encodeURIComponent(mode)}`
      );
    },

    async chatAboutRecommendations(studentId, payload) {
      return request(`/students/${studentId}/recommendations/chat`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async getRisk(studentId) {
      return request(`/students/${studentId}/risk`);
    },

    async getProgress(studentId) {
      return request(`/students/${studentId}/risk`);
    },

    async getSimulationSetup(studentId) {
      return request(`/students/${studentId}/simulation/setup`);
    },

    async runSimulation(studentId, payload) {
      return request(`/students/${studentId}/simulation/run`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  },

  // Transcripts (CRUD + AI PDF Upload)
  transcripts: {
    async getByStudent(studentId) {
      return request(`/transcripts/student/${studentId}`);
    },

    async uploadPdf(studentId, file, mode = 'replace') {
      const formData = new FormData();
      formData.append('file', file);
      return request(`/transcripts/student/${studentId}/upload-pdf?mode=${encodeURIComponent(mode)}`, {
        method: 'POST',
        body: formData,
      });
    },

    async updateByStudent(studentId, records) {
      return request(`/transcripts/student/${studentId}`, {
        method: 'PUT',
        body: JSON.stringify({ records }),
      });
    },

    async setGrade(studentId, { semester, course_code, grade }) {
      return request(`/transcripts/student/${studentId}/grades`, {
        method: 'POST',
        body: JSON.stringify({ semester, course_code, grade }),
      });
    },

    async addSemester(studentId, { courses, initial_grades }) {
      return request(`/transcripts/student/${studentId}/add-semester`, {
        method: 'POST',
        body: JSON.stringify({ courses, initial_grades }),
      });
    },

    async deleteByStudent(studentId) {
      return request(`/transcripts/student/${studentId}`, {
        method: 'DELETE',
      });
    },
  },

  // Currently Taking Courses (Student semester-in-progress)
  currentCourses: {
    async getByStudent(studentId) {
      return request(`/current-courses/student/${studentId}`);
    },
    async updateByStudent(studentId, { semester, courses }) {
      return request(`/current-courses/student/${studentId}`, {
        method: 'PUT',
        body: JSON.stringify({ semester, courses }),
      });
    },
    async clearByStudent(studentId) {
      return request(`/current-courses/student/${studentId}`, {
        method: 'DELETE',
      });
    },
  },
};

export default api;
