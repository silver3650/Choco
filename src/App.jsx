import React, { useState, useEffect } from 'react';
import { 
  Church, LogOut, ChevronUp, AlertCircle, CheckCircle2, FileText, 
  X, Calendar, UserCircle, Phone, MessageCircle, MessageSquare, Sparkles 
} from 'lucide-react';

import { supabase } from './supabase'; 

import Auth from './components/Auth';
import BottomNav from './components/BottomNav';
import Dashboard from './components/Dashboard';
import Attendance from './components/Attendance';
import StudentList from './components/StudentList';
import Profile from './components/Profile';
import Community from './components/Community';
import AdminCenter from './components/AdminCenter';
import SuperAdminCenter from './components/SuperAdminCenter';
import EventCenter from './components/EventCenter';
import DevTalkModal from './components/DevTalkModal';
import StudentBatchImportModal from './components/StudentBatchImportModal';

export default function App() {
  const getKSTToday = () => {
    const curr = new Date();
    const utc = curr.getTime() + (curr.getTimezoneOffset() * 60 * 1000);
    return new Date(utc + (9 * 60 * 60 * 1000));
  };

  const getLocalYYYYMMDD = (d) => {
    const target = d ? new Date(d) : getKSTToday();
    const yyyy = target.getFullYear();
    const mm = String(target.getMonth() + 1).padStart(2, '0');
    const dd = String(target.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const formatBirthValue = (val) => {
    if (!val) return '';
    const v = String(val).replace(/\D/g, '').slice(0, 8);
    if (v.length === 8) return `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
    if (v.length === 6) {
      const yy = parseInt(v.slice(0, 2), 10);
      const prefix = yy >= 50 ? '19' : '20';
      return `${prefix}${v.slice(0, 2)}-${v.slice(2, 4)}-${v.slice(4, 6)}`;
    }
    return String(val).trim();
  };

  const mapStudentRow = (s) => ({
    ...s,
    birth: formatBirthValue(s.birth),
    group: s.class_name,
    parentsRelation: s.parents_relation || '모',
    parentsName: s.parents_name || '',
    parentsPhone: s.parents_phone || '',
    baptism: s.baptism || '미세례',
    consecutiveAbsences: s.consecutive_absences,
    prayer: s.prayer_requests,
    prayedCount: s.prayed_count || 0,
    specialEvent: s.special_event || '',
    status: s.status || '재적',
    excludeRequest: s.exclude_request || false,
  });

  const GRADE_OPTIONS = ['중1', '중2', '중3', '고1', '고2', '고3'];

  const [currentTab, setCurrentTab] = useState('dashboard');
  const [communityTab, setCommunityTab] = useState('notice');
  const [students, setStudents] = useState([]);
  const [attendance, setAttendance] = useState({});
  const [sundayAttendance, setSundayAttendance] = useState({});
  const [sundayDate, setSundayDate] = useState('');
  
  const [selectedAttDate, setSelectedAttDate] = useState(getLocalYYYYMMDD());
  
  const [logs, setLogs] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [pendingTeachers, setPendingTeachers] = useState([]);
  
  const [duties, setDuties] = useState([]);
  const [posts, setPosts] = useState([]);
  const [banner, setBanner] = useState(null); 
  
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [studentSearch, setStudentSearch] = useState('');

  const [isAuthenticated, setIsAuthenticated] = useState(() => localStorage.getItem('app_isAuthenticated') === 'true');
  const [userRole, setUserRole] = useState(() => localStorage.getItem('app_userRole') || ''); 
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem('app_currentUser');
    return saved ? JSON.parse(saved) : null;
  }); 

  const [authMode, setAuthMode] = useState('login');

  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [signupForm, setSignupForm] = useState({ name: '', phone: '', email: '', password: '', birth: '' });
  const [createChurchForm, setCreateChurchForm] = useState({ churchName: '', deptName: '', pastorName: '', address: '' });
  const [joinSearchQuery, setJoinSearchQuery] = useState('');
  const [selectedChurchToJoin, setSelectedChurchToJoin] = useState(null);

  const [quickLogModal, setQuickLogModal] = useState({ isOpen: false, student: null, existingLog: null });
  const [quickLogForm, setQuickLogForm] = useState({ text: '', method: '대면', date: getLocalYYYYMMDD() });
  
  const [editStudentModal, setEditStudentModal] = useState({ isOpen: false, student: null, isNew: false });
  const [batchImportOpen, setBatchImportOpen] = useState(false);
  const [postModal, setPostModal] = useState({ isOpen: false, post: null });
  const [editDutyModal, setEditDutyModal] = useState({ isOpen: false, duty: null });
  const [myProfileModal, setMyProfileModal] = useState({ isOpen: false, name: '', phone: '', birth: '', email: '' });

  const [prayerPopup, setPrayerPopup] = useState({ isOpen: false, student: null });
  const [bannerModal, setBannerModal] = useState({ isOpen: false, type: '', data: null });

  const [toast, setToast] = useState({ isOpen: false, message: '', type: 'success' });
  const [confirmDialog, setConfirmDialog] = useState({ isOpen: false, message: '', onConfirm: null });
  
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [devTalkOpen, setDevTalkOpen] = useState(false); 

  const [hasNewCommunity, setHasNewCommunity] = useState(false);
  const [hasNewEvent, setHasNewEvent] = useState(false);

  const saveAuthState = (user, role) => {
    localStorage.setItem('app_isAuthenticated', 'true');
    localStorage.setItem('app_userRole', role);
    localStorage.setItem('app_currentUser', JSON.stringify(user));
  };
  const clearAuthState = () => {
    localStorage.removeItem('app_isAuthenticated');
    localStorage.removeItem('app_userRole');
    localStorage.removeItem('app_currentUser');
  };

  const showToast = (message, type = 'success') => {
    setToast({ isOpen: true, message, type });
    setTimeout(() => setToast(prev => prev.message === message ? { ...prev, isOpen: false } : prev), 3000);
  };
  const handleConfirm = (message, onConfirmCallback) => setConfirmDialog({ isOpen: true, message, onConfirm: onConfirmCallback });
  const executeConfirm = () => { if(confirmDialog.onConfirm) confirmDialog.onConfirm(); setConfirmDialog({ isOpen: false, message: '', onConfirm: null }); };
  const closeConfirm = () => setConfirmDialog({ isOpen: false, message: '', onConfirm: null });
  
  const handleMainScroll = (e) => setShowScrollTop(e.target.scrollTop > 200);
  
  useEffect(() => {
    const handleWindowScroll = () => {
      if (window.scrollY > 200) setShowScrollTop(true);
      else if (document.getElementById('main-scroll-area')?.scrollTop <= 200) setShowScrollTop(false);
    };
    window.addEventListener('scroll', handleWindowScroll);
    return () => window.removeEventListener('scroll', handleWindowScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' }); 
    document.getElementById('main-scroll-area')?.scrollTo({ top: 0, behavior: 'smooth' }); 
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    document.getElementById('main-scroll-area')?.scrollTo({ top: 0, behavior: 'auto' });

    if (currentTab === 'community') {
      setHasNewCommunity(false);
      localStorage.setItem('last_checked_community', Date.now().toString());
    }
    if (currentTab === 'events') {
      setHasNewEvent(false);
      localStorage.setItem('last_checked_event', Date.now().toString());
    }
  }, [currentTab]);

  const activeStudents = students.filter(s => s.status !== '재적제외');

  const uniqueGroups = ['전체', ...Array.from(new Set(activeStudents.map(s => s.group)))];

  const visibleStudents = (userRole === '교사' && currentUser?.group && currentUser.group !== '전체' && currentUser.group !== '총괄')
    ? activeStudents.filter(s => s.group === currentUser.group)
    : activeStudents;
    
  const listStudents = (userRole === '교사' && currentUser?.group && currentUser.group !== '전체' && currentUser.group !== '총괄')
    ? students.filter(s => s.group === currentUser.group)
    : students;
    
  const visibleGroups = (userRole === '교사' && currentUser?.group && currentUser.group !== '전체' && currentUser.group !== '총괄')
    ? ['전체', currentUser.group]
    : uniqueGroups;

  const todayObj = getKSTToday();
  const currentMonthStr = String(todayObj.getMonth() + 1).padStart(2, '0');
  
  const targetStudents = userRole === '교사' ? visibleStudents : activeStudents;

  const monthBirthdays = targetStudents.filter(s => {
    if (!s.birth) return false;
    const parts = s.birth.split(/[^0-9]/).filter(Boolean);
    let m = '';
    
    if (parts.length >= 2) {
      m = parts[0].length === 4 ? parts[1] : parts[0];
    } else if (parts.length === 1 && parts[0].length >= 6) {
      m = parts[0].substring(4, 6);
    }
    return parseInt(m, 10) === parseInt(currentMonthStr, 10);
  });
  
  // ⭐ 기한이 지난 '주요 일정 및 시험' 자동 미노출 필터
  const isUpcomingOrTodayEvent = (eventText, baseToday) => {
    if (!eventText || !eventText.trim()) return false;

    const todayStart = new Date(baseToday.getFullYear(), baseToday.getMonth(), baseToday.getDate());
    const currYear = baseToday.getFullYear();
    const currMonth = baseToday.getMonth() + 1;

    // 연말(11~12월)에 입력된 내년 초(1~2월) 일정은 다음 해로 자동 인식
    const resolveYear = (m) => {
      if (currMonth >= 11 && m <= 2) return currYear + 1;
      if (currMonth <= 2 && m >= 11) return currYear - 1;
      return currYear;
    };

    const text = eventText.trim();
    let endDate = null;

    // 1) 연도 포함 날짜 (예: 2026-06-26 ~ 2026-06-30, 2026.12.28)
    const fullDates = [...text.matchAll(/(20\d{2})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})/g)];
    if (fullDates.length > 0) {
      const last = fullDates[fullDates.length - 1];
      endDate = new Date(parseInt(last[1], 10), parseInt(last[2], 10) - 1, parseInt(last[3], 10));
    } else {
      // 2) 월/일 ~ 월/일 (예: 6/28~7/2, 6월 28일-7월 2일)
      const rangeWithMonth = text.match(/(\d{1,2})\s*[/월.]\s*(\d{1,2})\s*일?\s*[~-]\s*(\d{1,2})\s*[/월.]\s*(\d{1,2})/);
      if (rangeWithMonth) {
        const endM = parseInt(rangeWithMonth[3], 10);
        const endD = parseInt(rangeWithMonth[4], 10);
        endDate = new Date(resolveYear(endM), endM - 1, endD);
      } else {
        // 3) 같은 달 기간 (예: 6/26-30 기말고사, 6/15~18)
        const rangeSameMonth = text.match(/(\d{1,2})\s*[/월.]\s*(\d{1,2})\s*일?\s*[~-]\s*(\d{1,2})/);
        if (rangeSameMonth) {
          const m = parseInt(rangeSameMonth[1], 10);
          const endD = parseInt(rangeSameMonth[3], 10);
          endDate = new Date(resolveYear(m), m - 1, endD);
        } else {
          // 4) 단일 날짜 (예: 12/28, 12월 28일)
          const singleDate = text.match(/(\d{1,2})\s*[/월.]\s*(\d{1,2})/);
          if (singleDate) {
            const m = parseInt(singleDate[1], 10);
            const d = parseInt(singleDate[2], 10);
            if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
              endDate = new Date(resolveYear(m), m - 1, d);
            }
          }
        }
      }
    }

    // 날짜 형식이 없는 일반 텍스트 일정은 그대로 노출
    if (!endDate || isNaN(endDate.getTime())) return true;

    return endDate >= todayStart;
  };

  const eventStudents = targetStudents.filter(s => isUpcomingOrTodayEvent(s.specialEvent, todayObj));

  useEffect(() => {
    if (isAuthenticated && visibleStudents.length > 0 && currentTab === 'dashboard') {
      const today = getKSTToday();
      const todayStr = getLocalYYYYMMDD(today);
      if (today.getDay() === 6) {
        if (localStorage.getItem('prayerPopupConfirmedDate') !== todayStr) {
          const studentsWithPrayer = visibleStudents.filter(s => s.prayer && s.prayer.trim() !== '');
          if (studentsWithPrayer.length > 0) {
            const randomStudent = studentsWithPrayer[Math.floor(Math.random() * studentsWithPrayer.length)];
            setPrayerPopup({ isOpen: true, student: randomStudent });
          }
        }
      }
    }
  }, [isAuthenticated, visibleStudents.length, currentTab]);

  useEffect(() => {
    if (isAuthenticated && currentUser?.churchId) {
      fetchAppData(currentUser.churchId);
    }
  }, [isAuthenticated, currentUser?.churchId]); 

  const fetchAttendanceByDate = async (dateStr) => {
    const { data: attData } = await supabase.from('attendance').select('*').eq('attendance_date', dateStr);
    const attObj = {};
    if (attData) {
      attData.forEach(a => { attObj[a.student_id] = a.status });
    }
    setAttendance(attObj);
  };

  const fetchAppData = async (churchId) => {
    const [
      { data: studentsData }, { data: teachersData }, { data: postsData }, 
      { data: dutiesData }, { data: logsData }, { data: bannerData }, { data: eventsData }
    ] = await Promise.all([
      supabase.from('students').select('*').eq('church_id', churchId).order('id', { ascending: true }),
      supabase.from('teachers').select('*').eq('church_id', churchId),
      supabase.from('posts').select('*').eq('church_id', churchId),
      supabase.from('duties').select('*').eq('church_id', churchId).order('duty_date', { ascending: true }), 
      supabase.from('visitation_logs').select('*'),
      supabase.from('church_banners').select('*').eq('church_id', churchId).order('id', { ascending: false }),
      supabase.from('events').select('created_at').eq('church_id', churchId).order('created_at', { ascending: false }).limit(1)
    ]);

    if (studentsData) {
      setStudents(studentsData.map(mapStudentRow));
    }
    
    if (postsData) {
      setPosts(postsData.map(p => ({ ...p, type: p.post_type, hasFile: p.has_file, date: p.post_date })));
      
      if (postsData.length > 0) {
        const lastCheckedCommunity = localStorage.getItem('last_checked_community') || '0';
        const latestPostTime = Math.max(...postsData.map(p => new Date(p.created_at || p.post_date).getTime()));
        if (latestPostTime > Number(lastCheckedCommunity)) {
          setHasNewCommunity(true);
        }
      }
    }
    
    if (eventsData && eventsData.length > 0) {
      const lastCheckedEvent = localStorage.getItem('last_checked_event') || '0';
      const latestEventTime = new Date(eventsData[0].created_at).getTime();
      if (latestEventTime > Number(lastCheckedEvent)) {
        setHasNewEvent(true);
      }
    }

    if (dutiesData) setDuties(dutiesData.map(d => ({ ...d, month: d.duty_month, date: d.duty_date })));
    if (logsData) setLogs(logsData.map(l => ({ ...l, studentId: l.student_id, date: l.visit_date, teacher: l.teacher_name })));

    if (bannerData && bannerData.length > 0) {
      const todayStr = getLocalYYYYMMDD();
      const activeBanner = bannerData.find(b => b.start_date <= todayStr && b.end_date >= todayStr);
      setBanner(activeBanner || null);
    } else {
      setBanner(null);
    }

    if (teachersData) {
      const mappedTeachers = teachersData.filter(t => t.role !== '가입대기').map(t => ({ ...t, group: t.class_name }));
      setTeachers(mappedTeachers);

      const mappedPending = teachersData.filter(t => t.role === '가입대기').map(t => ({ ...t, group: '미정', date: new Date(t.created_at).toLocaleDateString() }));
      setPendingTeachers(mappedPending);

      if (currentUser?.id) {
        const updatedMe = mappedTeachers.find(t => t.id === currentUser.id);
        if (updatedMe) {
          const updatedUserObj = { ...currentUser, name: updatedMe.name, email: updatedMe.email, phone: updatedMe.phone, birth: updatedMe.birth, group: updatedMe.group, originalRole: updatedMe.role };
          setCurrentUser(updatedUserObj);
          localStorage.setItem('app_currentUser', JSON.stringify(updatedUserObj));
          
          if (updatedMe.role === '교사' && userRole !== '교사') {
            setUserRole('교사');
            localStorage.setItem('app_userRole', '교사');
            if (currentTab === 'admin') setCurrentTab('dashboard');
          }
        }
      }
    }

    await fetchAttendanceByDate(selectedAttDate);

    const today = getKSTToday();
    const dayOfWeek = today.getDay(); 
    const lastSunday = getKSTToday();
    lastSunday.setDate(today.getDate() - dayOfWeek);
    
    const lastSundayStr = getLocalYYYYMMDD(lastSunday);

    const { data: sundayAttData } = await supabase.from('attendance').select('*').eq('attendance_date', lastSundayStr);
    if (sundayAttData) {
      const sundayAttObj = {};
      sundayAttData.forEach(a => { sundayAttObj[a.student_id] = a.status });
      setSundayAttendance(sundayAttObj);
    } else {
      setSundayAttendance({});
    }
    setSundayDate(lastSundayStr);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const loginInput = loginForm.email?.trim() || ''; 
      if (!loginInput) {
        showToast("이메일 또는 이름을 입력해주세요.", "error");
        return;
      }

      if (loginInput === 'admin' || loginInput === '관리자') {
         const { data: firstTeacher, error: adminErr } = await supabase.from('teachers').select('*').order('id', { ascending: true }).limit(1).maybeSingle();
         if(adminErr) throw adminErr;
         if(firstTeacher) {
           const { data: church } = await supabase.from('churches').select('*').eq('id', firstTeacher.church_id).single();
           const actualRole = firstTeacher.role === '교사' ? '교사' : '담당목사';
           const adminUserObj = { id: firstTeacher.id, name: firstTeacher.name, email: firstTeacher.email, phone: firstTeacher.phone, birth: firstTeacher.birth, group: firstTeacher.class_name, churchId: church.id, churchName: church.name, deptName: church.dept, address: church.address, pastorName: church.pastor_name, logo: church.logo, originalRole: firstTeacher.role };
           
           setUserRole(actualRole);
           setCurrentUser(adminUserObj);
           setIsAuthenticated(true);
           saveAuthState(adminUserObj, actualRole);

           showToast(`[마스터키] ${firstTeacher.name} 관리자 계정으로 접속했습니다.`, "info");
           return;
         }
      }

      let myTeacher = null;
      let dbError = null;

      if (loginInput.includes('@')) {
         const { data, error } = await supabase.from('teachers').select('*').eq('email', loginInput).limit(1).maybeSingle();
         myTeacher = data;
         dbError = error;
      } else {
         const { data, error } = await supabase.from('teachers').select('*').eq('name', loginInput).limit(1).maybeSingle();
         myTeacher = data;
         dbError = error;
      }

      if (dbError) {
         showToast("서버와 통신하는 중 문제가 발생했습니다.", "error");
         return;
      }

      if (!myTeacher) {
         showToast(`'${loginInput}' 계정을 찾을 수 없습니다. (이름으로 다시 시도해보세요)`, "error");
         return;
      }

      if (myTeacher.password && loginForm.password && myTeacher.password !== loginForm.password) {
         showToast("비밀번호가 일치하지 않습니다.", "error");
         return;
      }

      if (myTeacher.role === '가입대기') {
         showToast("관리자의 가입 승인을 대기 중입니다. 승인 후 이용 가능합니다.", "error");
         return;
      }

      const { data: church, error: churchErr } = await supabase.from('churches').select('*').eq('id', myTeacher.church_id).single();
      if (churchErr || !church) {
         showToast("소속된 교회 정보를 찾을 수 없습니다.", "error");
         return;
      }

      const actualRole = myTeacher.role === '교사' ? '교사' : '담당목사';
      const userObj = { id: myTeacher.id, name: myTeacher.name, email: myTeacher.email, phone: myTeacher.phone, birth: myTeacher.birth, group: myTeacher.class_name, churchId: church.id, churchName: church.name, deptName: church.dept, address: church.address, pastorName: church.pastor_name, logo: church.logo, originalRole: myTeacher.role };
      
      setUserRole(actualRole);
      setCurrentUser(userObj);
      setIsAuthenticated(true);
      saveAuthState(userObj, actualRole);

      showToast(`환영합니다, ${myTeacher.name} 선생님!`);

    } catch (err) {
      showToast("오류가 발생했습니다: " + (err.message || "알 수 없는 에러"), "error");
    }
  };

  const handleSignup = (e) => { 
    e.preventDefault(); 
    setCurrentUser({ 
      name: signupForm.name, 
      email: signupForm.email, 
      password: signupForm.password,
      phone: signupForm.phone, 
      birth: signupForm.birth 
    }); 
    setAuthMode('select_church'); 
  };

  const handleCreateChurch = async (e) => {
    e.preventDefault();
    const { data: churchData, error: churchError } = await supabase.from('churches')
      .insert([{ 
        name: createChurchForm.churchName, 
        dept: createChurchForm.deptName, 
        address: createChurchForm.address,
        pastor_name: createChurchForm.pastorName
      }])
      .select().single();
    if (churchError) { showToast("교회 생성에 실패했습니다.", "error"); return; }
    
    const { data: teacherData } = await supabase.from('teachers').insert([{ 
      church_id: churchData.id, 
      name: currentUser.name, 
      email: currentUser.email,
      password: currentUser.password,
      phone: currentUser.phone, 
      birth: currentUser.birth, 
      role: '담당목사', 
      class_name: '전체' 
    }]).select().single();

    const newUserObj = { ...currentUser, id: teacherData.id, group: '전체', churchId: churchData.id, churchName: churchData.name, deptName: churchData.dept, address: churchData.address, pastorName: churchData.pastor_name, originalRole: '담당목사' };
    
    setUserRole('담당목사');
    setCurrentUser(newUserObj);
    setIsAuthenticated(true);
    saveAuthState(newUserObj, '담당목사');
  };

  const handleJoinChurch = async (e) => { 
    e.preventDefault(); 
    try {
      const { error } = await supabase.from('teachers').insert([{ 
        church_id: selectedChurchToJoin.id, 
        name: currentUser.name, 
        email: currentUser.email || null,
        password: currentUser.password || null,
        phone: currentUser.phone, 
        birth: currentUser.birth, 
        role: '가입대기', 
        class_name: '미정' 
      }]);

      if (error) { 
        alert(`가입 실패!\n원인: ${error.message}\n이미 가입된 이메일이거나 시스템 오류일 수 있습니다.`);
        showToast("가입 신청 중 오류가 발생했습니다.", "error"); 
        return; 
      }
      setAuthMode('pending'); 
    } catch (err) {
      alert("네트워크 또는 알 수 없는 오류가 발생했습니다.");
    }
  };
  
  const handleLogout = () => {
    setMyProfileModal(prev => ({ ...prev, isOpen: false })); 
    handleConfirm("로그아웃 하시겠습니까?", () => { 
      setIsAuthenticated(false); 
      setCurrentUser(null); 
      setUserRole(''); 
      setAuthMode('login'); 
      setCurrentTab('dashboard'); 
      setLoginForm({ email: '', password: '' }); 
      setStudents([]); 
      setTeachers([]); 
      setPosts([]); 
      setDuties([]); 
      setLogs([]); 
      setAttendance({}); 
      setSundayAttendance({}); 
      clearAuthState(); 
    });
  };

  const handleAttendance = async (id, status) => {
    setAttendance(prev => ({ ...prev, [id]: status }));
    
    if (sundayDate === selectedAttDate) setSundayAttendance(prev => ({ ...prev, [id]: status }));

    const { data: existing } = await supabase.from('attendance').select('id').eq('student_id', id).eq('attendance_date', selectedAttDate).single();
    if (existing) await supabase.from('attendance').update({ status }).eq('id', existing.id);
    else await supabase.from('attendance').insert([{ student_id: id, attendance_date: selectedAttDate, status }]);
  };

  const handleAllPresent = async (filteredStudents) => {
    const newAttendance = { ...attendance };
    const newSundayAtt = { ...sundayAttendance };
    const inserts = [];
    filteredStudents.forEach(student => {
       if (newAttendance[student.id] === '미입력' || !newAttendance[student.id]) {
           newAttendance[student.id] = '출석';
           if (sundayDate === selectedAttDate) newSundayAtt[student.id] = '출석';
           inserts.push({ student_id: student.id, attendance_date: selectedAttDate, status: '출석' });
       }
    });
    setAttendance(newAttendance);
    if (sundayDate === selectedAttDate) setSundayAttendance(newSundayAtt);

    if (inserts.length > 0) await supabase.from('attendance').insert(inserts);
    showToast(`해당 날짜(${selectedAttDate})에 일괄 '출석' 처리되었습니다.`);
  };

  const saveStudentInfo = async () => {
    if (!editStudentModal.student?.name?.trim()) {
      showToast('학생 이름을 입력해 주세요.', 'error');
      return;
    }

    const studentData = { 
        church_id: currentUser.churchId, 
        name: editStudentModal.student.name, 
        birth: formatBirthValue(editStudentModal.student.birth), 
        class_name: editStudentModal.student.group, 
        grade: editStudentModal.student.grade, 
        school: editStudentModal.student.school, 
        phone: editStudentModal.student.phone, 
        parents_relation: editStudentModal.student.parentsRelation || '모',
        parents_name: editStudentModal.student.parentsName || '', 
        parents_phone: editStudentModal.student.parentsPhone || '', 
        baptism: editStudentModal.student.baptism || '미세례',
        prayer_requests: editStudentModal.student.prayer,
        gender: editStudentModal.student.gender,
        special_event: editStudentModal.student.specialEvent 
    };
    
    if (editStudentModal.isNew) {
      const { data, error } = await supabase.from('students').insert([studentData]).select().single();
      if (!error && data) {
        setStudents([...students, mapStudentRow(data)]);
        showToast('신규 학생이 등록되었습니다.');
      } else {
        showToast(`등록 실패: ${error?.message || '오류'}`, 'error');
        return;
      }
    } else {
      const { data, error } = await supabase.from('students').update(studentData).eq('id', editStudentModal.student.id).select().single();
      if (!error && data) {
        const mapped = mapStudentRow(data);
        setStudents(students.map(s => s.id === data.id ? mapped : s));
        if (selectedStudent?.id === data.id) setSelectedStudent(mapped);
        showToast('학생 정보가 업데이트되었습니다.');
      } else {
        showToast(`수정 실패: ${error?.message || '오류'}`, 'error');
        return;
      }
    }
    closeEditStudent();
  };

  const handleRequestExcludeFromModal = async () => {
    const isTeacher = userRole === '교사';
    const msg = isTeacher 
      ? "이 학생을 장기결석(재적제외) 처리하도록 요청하시겠습니까?\n(관리자 승인 후 제외됩니다)" 
      : "이 학생을 즉시 재적 인원에서 제외하시겠습니까?";
      
    if(!window.confirm(msg)) return;
    
    const updateData = isTeacher ? { exclude_request: true } : { status: '재적제외', exclude_request: false };
    const { error } = await supabase.from('students').update(updateData).eq('id', editStudentModal.student.id);
    
    if(!error) {
      setStudents(students.map(s => s.id === editStudentModal.student.id ? {...s, ...updateData, excludeRequest: updateData.exclude_request || false} : s));
      showToast(isTeacher ? "재적제외가 요청되었습니다." : "재적 제외 처리되었습니다.");
      closeEditStudent();
    } else {
      showToast("처리 중 오류가 발생했습니다.", "error");
    }
  };

  const saveQuickLog = async () => {
    if (quickLogForm.text.trim() === '') return;
    
    if (quickLogModal.existingLog) {
      const { data, error } = await supabase.from('visitation_logs')
        .update({ visit_date: quickLogForm.date, method: quickLogForm.method, content: quickLogForm.text })
        .eq('id', quickLogModal.existingLog.id)
        .select().single();
        
      if (!error && data) { 
        setLogs(logs.map(l => l.id === data.id ? { ...data, studentId: data.student_id, date: data.visit_date, teacher: data.teacher_name } : l)); 
        showToast('심방 기록이 수정되었습니다.'); 
      } else {
        showToast('심방 기록 수정에 실패했습니다.', 'error');
      }
    } else {
      const logData = { student_id: quickLogModal.student.id, visit_date: quickLogForm.date, method: quickLogForm.method, content: quickLogForm.text, teacher_name: currentUser?.name || '시스템' };
      const { data, error } = await supabase.from('visitation_logs').insert([logData]).select().single();
      
      if (!error && data) { 
        setLogs([{ ...data, studentId: data.student_id, date: data.visit_date, teacher: data.teacher_name }, ...logs]); 
        showToast('새 심방 기록이 추가되었습니다.'); 
      }
    }
    closeQuickLog();
  };

  const saveEditDuty = async () => {
    const { data, error } = await supabase.from('duties').update({ leader: editDutyModal.duty.leader, prayer: editDutyModal.duty.prayer }).eq('id', editDutyModal.duty.id).select().single();
    if (!error && data) { setDuties(duties.map(d => d.id === data.id ? { ...data, month: data.duty_month, date: d.duty_date } : d)); showToast('예배 순서가 업데이트되었습니다.'); }
    closeEditDuty();
  };

  const openMyProfile = () => setMyProfileModal({ isOpen: true, name: currentUser.name || '', phone: currentUser.phone || '', birth: currentUser.birth || '', email: currentUser.email || '' });
  const closeMyProfile = () => setMyProfileModal({ isOpen: false, name: '', phone: '', birth: '', email: '' });
  
  const saveMyProfile = async () => {
    if (!myProfileModal.name.trim()) return;
    const { error } = await supabase.from('teachers').update({ name: myProfileModal.name, email: myProfileModal.email, phone: myProfileModal.phone, birth: myProfileModal.birth }).eq('id', currentUser.id);
    if (error) showToast("프로필 수정에 실패했습니다.", "error");
    else {
      showToast("내 프로필이 업데이트되었습니다.");
      const updatedUser = { ...currentUser, name: myProfileModal.name, email: myProfileModal.email, phone: myProfileModal.phone, birth: myProfileModal.birth };
      setCurrentUser(updatedUser);
      localStorage.setItem('app_currentUser', JSON.stringify(updatedUser)); 
      setTeachers(teachers.map(t => t.id === currentUser.id ? { ...t, name: myProfileModal.name, email: myProfileModal.email, phone: myProfileModal.phone, birth: myProfileModal.birth } : t));
      closeMyProfile();
    }
  };

  const navigateToProfile = (student) => { setSelectedStudent(student); setCurrentTab('profile'); };
  
  const openQuickLog = (student, existingLog = null) => { 
    setQuickLogModal({ isOpen: true, student, existingLog }); 
    if (existingLog) {
      setQuickLogForm({ text: existingLog.content, method: existingLog.method || '대면', date: existingLog.date });
    } else {
      setQuickLogForm({ text: '', method: '대면', date: getLocalYYYYMMDD() }); 
    }
  };
  
  const closeQuickLog = () => setQuickLogModal({ isOpen: false, student: null, existingLog: null });
  
  const openEditStudent = (student, isNew = false) => {
    if (isNew) {
      const defaultGrp = userRole === '교사'
        ? currentUser.group
        : (visibleGroups.find(g => g !== '전체') || '1반');
      setEditStudentModal({
        isOpen: true,
        isNew: true,
        student: {
          id: Date.now(),
          name: '',
          birth: '',
          group: defaultGrp,
          grade: '중1',
          school: '',
          phone: '',
          parentsRelation: '모',
          parentsName: '',
          parentsPhone: '',
          baptism: '미세례',
          prayer: '',
          points: 0,
          consecutiveAbsences: 0,
          gender: '남',
          specialEvent: ''
        }
      });
    } else {
      setEditStudentModal({
        isOpen: true,
        isNew: false,
        student: {
          ...student,
          birth: formatBirthValue(student.birth),
          parentsRelation: student.parentsRelation || '모',
          parentsPhone: student.parentsPhone || '',
          baptism: student.baptism || '미세례',
        }
      });
    }
  };
  const closeEditStudent = () => setEditStudentModal({ isOpen: false, student: null, isNew: false });

  const handleEditChange = (e) => {
    let { name, value } = e.target;
    if (name === 'birth') {
      let v = value.replace(/\D/g, ''); 
      if (v.length > 8) v = v.substring(0, 8); 
      if (v.length > 6) value = `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}`;
      else if (v.length > 4) value = `${v.slice(0, 4)}-${v.slice(4)}`;
      else value = v;
    } else if (name === 'phone' || name === 'parentsPhone') {
      let v = value.replace(/\D/g, ''); 
      if (v.length > 11) v = v.substring(0, 11); 
      if (v.length > 7) value = `${v.slice(0, 3)}-${v.slice(3, 7)}-${v.slice(7)}`;
      else if (v.length > 3) value = `${v.slice(0, 3)}-${v.slice(3)}`;
      else value = v;
    }
    setEditStudentModal(prev => ({ ...prev, student: { ...prev.student, [name]: value } }));
  };

  const openEditDuty = (duty) => setEditDutyModal({ isOpen: true, duty: { ...duty } });
  const closeEditDuty = () => setEditDutyModal({ isOpen: false, duty: null });

  if (!isAuthenticated) {
    return (
      <>
        {toast.isOpen && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-99999 bg-stone-800/95 text-white px-5 py-3 rounded-full shadow-lg flex items-center animate-in slide-in-from-top-5 fade-in duration-300 min-w-50 justify-center">
            {toast.type === 'error' ? <AlertCircle size={18} className="mr-2 text-rose-400" /> : <CheckCircle2 size={18} className="mr-2 text-emerald-400" />}
            <span className="text-sm font-bold">{toast.message}</span>
          </div>
        )}
        <Auth authMode={authMode} setAuthMode={setAuthMode} loginForm={loginForm} setLoginForm={setLoginForm} signupForm={signupForm} setSignupForm={setSignupForm} createChurchForm={createChurchForm} setCreateChurchForm={setCreateChurchForm} joinSearchQuery={joinSearchQuery} setJoinSearchQuery={setJoinSearchQuery} selectedChurchToJoin={selectedChurchToJoin} setSelectedChurchToJoin={setSelectedChurchToJoin} handleLogin={handleLogin} handleSignup={handleSignup} handleCreateChurch={handleCreateChurch} handleJoinChurch={handleJoinChurch} currentUser={currentUser} setCurrentUser={setCurrentUser} />
      </>
    );
  }

  return (
    <div className="h-dvh bg-stone-100 font-sans flex justify-center overflow-hidden">
      <div className="w-full max-w-md bg-stone-50 h-full relative shadow-2xl flex flex-col overflow-hidden">
        
        <header className="bg-linear-to-r from-emerald-500 to-teal-500 text-white p-4 sticky top-0 z-10 shadow-md shrink-0">
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-3">
              {currentUser?.logo ? <img src={currentUser.logo} alt="logo" className="w-9 h-9 rounded-full bg-white object-cover border-2 border-emerald-200" /> : <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center border-2 border-white/40"><Church size={16} className="text-white drop-shadow-sm" /></div>}
              <div>
                <p className="text-[10px] text-emerald-50 font-bold leading-tight flex items-center drop-shadow-sm">{currentUser?.churchName} {currentUser?.address && <span className="ml-1 opacity-80 font-normal truncate max-w-30">({currentUser.address})</span>}</p>
                <h1 className="text-lg font-extrabold tracking-tight leading-tight drop-shadow-sm">{currentUser?.deptName} <span className="text-sm font-normal text-emerald-100 ml-1">({currentUser?.name})</span></h1>
              </div>
            </div>
            
            <div className="flex items-center space-x-2">
              {currentUser?.email === 'superadmin@admin.com' && (
                <button 
                  onClick={() => setCurrentTab('superadmin')} 
                  className="text-[10px] bg-rose-500 text-white px-2 py-1.5 rounded-full font-bold shadow-sm"
                >
                  총괄 관리
                </button>
              )}
              {(currentUser?.originalRole !== '교사' || currentUser?.name?.includes('차창현')) && (
                <button onClick={() => { 
                  const nextRole = userRole === '교사' ? (currentUser.originalRole === '교사' ? '담당목사' : currentUser.originalRole) : '교사'; 
                  setUserRole(nextRole); 
                  localStorage.setItem('app_userRole', nextRole); 
                  if (nextRole === '교사' && currentTab === 'admin') setCurrentTab('dashboard'); 
                }} className="text-[10px] bg-white/20 px-2 py-1.5 rounded-full font-bold transition-colors hover:bg-white/30 drop-shadow-sm">{userRole === '교사' ? '교사 모드' : '관리자 모드'}</button>
              )}
              
              <button onClick={() => setDevTalkOpen(true)} className="p-1.5 bg-white/10 hover:bg-white/20 rounded-md transition-colors" title="개발자톡 (의견 및 업데이트)"><MessageSquare size={14} className="text-white" /></button>
              <button onClick={openMyProfile} className="p-1.5 bg-white/10 hover:bg-white/20 rounded-md transition-colors" title="내 프로필"><UserCircle size={14} className="text-white" /></button>
            </div>
          </div>
        </header>

        <div id="main-scroll-area" onScroll={handleMainScroll} className="flex-1 overflow-y-auto pb-20 scroll-smooth relative">
          
          {currentTab === 'dashboard' && <Dashboard userRole={userRole} currentUser={currentUser} students={visibleStudents} allStudents={activeStudents} attendance={attendance} sundayAttendance={sundayAttendance} sundayDate={sundayDate} teachers={teachers} duties={duties} posts={posts} setCurrentTab={setCurrentTab} setCommunityTab={setCommunityTab} showToast={showToast} openQuickLog={openQuickLog} navigateToProfile={navigateToProfile} logs={logs} setPostModal={setPostModal} banner={banner} monthBirthdays={monthBirthdays} eventStudents={eventStudents} openBannerModal={(type, data) => setBannerModal({ isOpen: true, type, data })} />}
          
          {currentTab === 'attendance' && <Attendance userRole={userRole} currentUser={currentUser} students={visibleStudents} attendance={attendance} teachers={teachers} uniqueGroups={visibleGroups} handleAttendance={handleAttendance} handleAllPresent={handleAllPresent} showToast={showToast} selectedAttDate={selectedAttDate} setSelectedAttDate={setSelectedAttDate} fetchAttendanceByDate={fetchAttendanceByDate} />}
          
          {currentTab === 'students' && (
            <StudentList
              userRole={userRole}
              currentUser={currentUser}
              students={listStudents}
              setStudents={setStudents}
              studentSearch={studentSearch}
              setStudentSearch={setStudentSearch}
              openEditStudent={openEditStudent}
              openBatchImport={() => setBatchImportOpen(true)}
              navigateToProfile={navigateToProfile}
              logs={logs}
            />
          )}
          
          {currentTab === 'community' && <Community userRole={userRole} currentUser={currentUser} posts={posts} setPosts={setPosts} duties={duties} setDuties={setDuties} communityTab={communityTab} setCommunityTab={setCommunityTab} showToast={showToast} setPostModal={setPostModal} students={visibleStudents} setStudents={setStudents} />}
          {currentTab === 'profile' && <Profile selectedStudent={selectedStudent} logs={logs} setLogs={setLogs} setCurrentTab={setCurrentTab} openEditStudent={openEditStudent} showToast={showToast} openQuickLog={openQuickLog} />}
          {currentTab === 'admin' && <AdminCenter currentUser={currentUser} setCurrentUser={setCurrentUser} students={activeStudents} setStudents={setStudents} teachers={teachers} setTeachers={setTeachers} pendingTeachers={pendingTeachers} setPendingTeachers={setPendingTeachers} uniqueGroups={uniqueGroups} showToast={showToast} banner={banner} setBanner={setBanner} />}
          {currentTab === 'superadmin' && <SuperAdminCenter currentUser={currentUser} setCurrentUser={setCurrentUser} showToast={showToast} setCurrentTab={setCurrentTab} />}
          {currentTab === 'events' && <EventCenter userRole={userRole} currentUser={currentUser} students={activeStudents} showToast={showToast} />}
          
          <div className="mt-8 pb-6 text-center">
            <p className="text-[10px] text-stone-400 font-medium tracking-tight">Copyright ⓒ 2026 NGM. All right reserved.</p>
          </div>
        </div>

        {/* 신입생 자동 매핑 · 일괄 등록 모달 */}
        <StudentBatchImportModal
          isOpen={batchImportOpen}
          onClose={() => setBatchImportOpen(false)}
          currentUser={currentUser}
          userRole={userRole}
          visibleGroups={visibleGroups}
          onImportSuccess={(insertedRows) => {
            setStudents(prev => [...prev, ...insertedRows.map(mapStudentRow)]);
          }}
          showToast={showToast}
        />

        {myProfileModal.isOpen && (
          <div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center p-4 border-b border-stone-100 bg-white"><h3 className="font-bold text-stone-800 flex items-center text-sm"><UserCircle size={18} className="mr-2 text-emerald-500" /> 내 프로필 설정</h3><button onClick={closeMyProfile} className="text-stone-400 hover:text-stone-600 bg-stone-100 rounded-full p-1 transition-colors"><X size={16} /></button></div>
              <div className="p-5 space-y-4">
                <div className="bg-stone-50 p-3 rounded-lg border border-stone-100 mb-4 flex justify-between items-center"><div><p className="text-xs font-bold text-stone-500 mb-1">현재 내 권한 및 소속</p><p className="text-sm font-bold text-stone-800">{currentUser.originalRole} <span className="text-stone-400 font-normal">|</span> {currentUser.group}</p></div><div className="text-[10px] text-stone-400 text-right leading-tight">*직분과 반 변경은<br/>관리자만 가능합니다.</div></div>
                <div><label className="block text-xs font-bold text-stone-600 mb-1">내 이름</label><input type="text" value={myProfileModal.name} onChange={(e) => setMyProfileModal({...myProfileModal, name: e.target.value})} className="w-full bg-white border border-stone-200 rounded-lg p-2.5 text-sm" /></div>
                <div><label className="block text-xs font-bold text-stone-600 mb-1">이메일 (로그인 시 사용)</label><input type="email" value={myProfileModal.email || ''} onChange={(e) => setMyProfileModal({...myProfileModal, email: e.target.value})} placeholder="예: user@church.com" className="w-full bg-white border border-stone-200 rounded-lg p-2.5 text-sm focus:ring-emerald-500" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="block text-xs font-bold text-stone-600 mb-1">연락처</label><input type="text" value={myProfileModal.phone} onChange={(e) => setMyProfileModal({...myProfileModal, phone: e.target.value})} className="w-full bg-white border border-stone-200 rounded-lg p-2.5 text-sm" /></div>
                  <div><label className="block text-xs font-bold text-stone-600 mb-1">생년월일</label><input type="text" value={myProfileModal.birth || ''} onChange={(e) => setMyProfileModal({...myProfileModal, birth: e.target.value})} placeholder="YYYY-MM-DD" className="w-full bg-white border border-stone-200 rounded-lg p-2.5 text-sm" /></div>
                </div>
              </div>
              <div className="p-4 border-t border-stone-100 bg-[#FFFCF9] flex justify-between items-center">
                <button onClick={handleLogout} className="flex items-center px-3 py-2 text-rose-500 bg-rose-50 hover:bg-rose-100 text-xs font-bold rounded-lg transition-colors">
                  <LogOut size={14} className="mr-1.5" /> 로그아웃
                </button>
                <div className="flex space-x-2">
                  <button onClick={closeMyProfile} className="px-4 py-2 bg-white border border-stone-200 text-stone-600 text-xs font-bold rounded-lg hover:bg-stone-50 transition-colors">취소</button>
                  <button onClick={saveMyProfile} className="px-4 py-2 bg-emerald-500 text-white text-xs font-bold rounded-lg shadow-sm hover:bg-emerald-600 transition-colors">저장</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {quickLogModal.isOpen && quickLogModal.student && (
          <div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center p-4 border-b border-stone-100">
                <h3 className="font-bold text-stone-800 flex items-center">
                  <FileText size={18} className="mr-2 text-emerald-500" />
                  {quickLogModal.student.name} <span className="text-sm text-stone-400 font-normal ml-1">심방 기록 {quickLogModal.existingLog ? '수정' : ''}</span>
                </h3>
                <button onClick={closeQuickLog} className="text-stone-400"><X size={18} /></button>
              </div>
              <div className="p-4 space-y-3">
                <div className="flex space-x-2">
                  <div className="flex-1">
                    <label className="text-[10px] font-bold text-stone-500 mb-1">심방 일자</label>
                    <input type="date" value={quickLogForm.date} onChange={(e) => setQuickLogForm({...quickLogForm, date: e.target.value})} className="w-full font-bold text-stone-700 text-xs p-2 bg-stone-50 rounded-lg border border-stone-200" />
                  </div>
                  <div className="flex-1">
                    <label className="text-[10px] font-bold text-stone-500 mb-1">심방 방법</label>
                    <select value={quickLogForm.method} onChange={(e) => setQuickLogForm({...quickLogForm, method: e.target.value})} className="w-full font-bold text-stone-700 text-xs p-2 bg-stone-50 rounded-lg border border-stone-200">
                      <option value="대면">대면</option>
                      <option value="전화">전화</option>
                      <option value="카톡/문자">카톡/문자</option>
                      <option value="기타">기타</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-stone-500 mb-1.5 block">빠른 사유 태그 (터치해서 추가)</label>
                  <div className="flex flex-wrap gap-1.5 mb-2.5">
                    {['#시험기간', '#아픔/병원', '#가족여행', '#학원/보충', '#단순결석', '#연락두절', '#부재중'].map(tag => {
                      const isSelected = quickLogForm.text.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            setQuickLogForm(prev => {
                              if (prev.text.includes(tag)) {
                                return { ...prev, text: prev.text.replace(tag, '').replace(/\s+/g, ' ').trim() };
                              }
                              return { ...prev, text: prev.text ? `${prev.text} ${tag}` : tag };
                            });
                          }}
                          className={`text-[11px] font-bold px-2 py-1 rounded-lg border transition-colors ${
                            isSelected
                              ? 'bg-emerald-500 text-white border-emerald-500'
                              : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-emerald-50 hover:text-emerald-600'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                  <label className="text-[10px] font-bold text-stone-500 mb-1 block">심방 내용</label>
                  <textarea
                    value={quickLogForm.text}
                    onChange={(e) => setQuickLogForm({...quickLogForm, text: e.target.value})}
                    placeholder="태그를 선택하거나 간단한 통화/카톡 내용을 기록해 주세요."
                    className="w-full text-sm p-3 bg-stone-50 rounded-xl border border-stone-200 h-24 resize-none"
                    autoFocus
                  />
                </div>
                <div className="flex space-x-2 pt-2">
                  <button onClick={closeQuickLog} className="flex-1 py-2.5 bg-stone-100 text-stone-600 text-sm font-bold rounded-xl">취소</button>
                  <button onClick={saveQuickLog} className="flex-1 py-2.5 bg-emerald-500 text-white text-sm font-bold rounded-xl">
                    {quickLogModal.existingLog ? '수정하기' : '저장하기'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        
        {postModal.isOpen && postModal.post && (
          <div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center p-4 border-b border-stone-100 bg-white">
                <span className={`text-[10px] font-bold px-2 py-1 rounded bg-emerald-100 text-emerald-600`}>{postModal.post.category || postModal.post.type === 'notice' ? '공지사항' : '자료실'}</span>
                <button onClick={() => setPostModal({ isOpen: false, post: null })} className="text-stone-400 bg-stone-100 rounded-full p-1"><X size={18} /></button>
              </div>
              <div className="p-5 overflow-y-auto max-h-[70vh]">
                <h3 className="font-bold text-stone-800 text-lg mb-2">{postModal.post.title}</h3>
                <div className="flex justify-between text-xs text-stone-400 mb-6 pb-4 border-b border-stone-100">
                  <span>작성자: {postModal.post.author}</span><span>{postModal.post.date}</span>
                </div>
                <p className="text-sm text-stone-700 whitespace-pre-wrap leading-relaxed">{postModal.post.content}</p>
                
                {postModal.post.image_url && (
                  <div className="mt-5">
                    <img src={postModal.post.image_url} alt="첨부 파일" className="w-full rounded-xl border border-stone-100 object-contain max-h-60" />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        
        {/* 학생 상세 정보 입력 모달 (학년 중1~고3 드롭다운 + 세례 유무 + 부모 연락처) */}
        {editStudentModal.isOpen && editStudentModal.student && (
          <div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
              <div className="flex justify-between items-center p-4 border-b border-stone-100 bg-white shrink-0">
                <h3 className="font-bold text-stone-800 flex items-center text-lg">
                  <UserCircle size={22} className="mr-2 text-emerald-500" />
                  학생 상세 정보
                </h3>
                <div className="flex items-center space-x-2">
                  {editStudentModal.isNew && (
                    <button
                      type="button"
                      onClick={() => {
                        closeEditStudent();
                        setBatchImportOpen(true);
                      }}
                      className="flex items-center text-[11px] bg-indigo-50 text-indigo-600 border border-indigo-200 px-2.5 py-1 rounded-lg font-bold hover:bg-indigo-100 transition-colors"
                    >
                      <Sparkles size={12} className="mr-1" /> 파일/사진 일괄등록
                    </button>
                  )}
                  <button onClick={closeEditStudent} className="text-stone-400 bg-stone-100 rounded-full p-1 hover:bg-stone-200 transition-colors">
                    <X size={20} />
                  </button>
                </div>
              </div>
              
              <div className="p-5 overflow-y-auto flex-1 space-y-4">
                <div className="grid grid-cols-2 gap-3.5">
                  <div className="col-span-2 flex space-x-2">
                    <div className="flex-1">
                      <label className="text-xs font-bold text-stone-600 mb-1 block">이름</label>
                      <input type="text" name="name" value={editStudentModal.student.name} onChange={handleEditChange} className="w-full bg-stone-50 border border-stone-200 rounded-lg p-2.5 text-sm outline-none focus:border-emerald-400 transition-colors" />
                    </div>
                    <div className="w-24">
                      <label className="text-xs font-bold text-stone-600 mb-1 block">성별</label>
                      <div className="grid grid-cols-2 bg-stone-100 p-1 rounded-lg h-[42px]">
                        {['남', '여'].map(g => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setEditStudentModal(prev => ({ ...prev, student: { ...prev.student, gender: g } }))}
                            className={`text-xs font-bold rounded-md transition-colors ${editStudentModal.student.gender === g ? 'bg-white text-emerald-600 shadow-sm' : 'text-stone-500'}`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-stone-600 mb-1 block">생년월일 (YYYY-MM-DD)</label>
                    <input type="text" name="birth" value={editStudentModal.student.birth} onChange={handleEditChange} placeholder="2012-03-15" className="w-full bg-stone-50 border border-stone-200 rounded-lg p-2.5 text-sm outline-none focus:border-emerald-400 transition-colors" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-stone-600 mb-1 block">소속 반</label>
                    <select name="group" value={editStudentModal.student.group} onChange={handleEditChange} className="w-full bg-stone-50 border border-stone-200 rounded-lg p-2.5 text-sm outline-none focus:border-emerald-400 transition-colors">
                      {visibleGroups.filter(g => g !== '전체').map(g => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-stone-600 mb-1 block">학년</label>
                    <select
                      name="grade"
                      value={editStudentModal.student.grade || ''}
                      onChange={handleEditChange}
                      className="w-full bg-stone-50 border border-stone-200 rounded-lg p-2.5 text-sm font-bold text-stone-700 outline-none focus:border-emerald-400 transition-colors"
                    >
                      <option value="">선택</option>
                      {editStudentModal.student.grade && !GRADE_OPTIONS.includes(editStudentModal.student.grade) && (
                        <option value={editStudentModal.student.grade}>{editStudentModal.student.grade}</option>
                      )}
                      {GRADE_OPTIONS.map(g => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-stone-600 mb-1 block">세례 유무</label>
                    <select
                      name="baptism"
                      value={editStudentModal.student.baptism || '미세례'}
                      onChange={handleEditChange}
                      className="w-full bg-stone-50 border border-stone-200 rounded-lg p-2.5 text-sm font-bold text-stone-700 outline-none focus:border-emerald-400 transition-colors"
                    >
                      <option value="미세례">미세례</option>
                      <option value="유아세례">유아세례</option>
                      <option value="입교">입교</option>
                      <option value="세례">세례</option>
                    </select>
                  </div>

                  <div className="col-span-2">
                    <label className="text-xs font-bold text-stone-600 mb-1 block">학교</label>
                    <input type="text" name="school" value={editStudentModal.student.school || ''} onChange={handleEditChange} className="w-full bg-stone-50 border border-stone-200 rounded-lg p-2.5 text-sm outline-none focus:border-emerald-400 transition-colors" />
                  </div>
                  
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-stone-600 mb-1 block">기념일 및 주요 일정 (예: 6/15~18 기말고사, 학교 축제 등)</label>
                    <input type="text" name="specialEvent" value={editStudentModal.student.specialEvent || ''} onChange={handleEditChange} placeholder="아이들의 소중한 세상 속 일정을 입력해 주세요." className="w-full bg-stone-50 border border-stone-200 rounded-lg p-2.5 text-sm outline-none focus:border-emerald-400 transition-colors" />
                  </div>
                  
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-stone-600 mb-1 block">학생 연락처</label>
                    <div className="flex items-center space-x-2">
                      <input type="text" name="phone" value={editStudentModal.student.phone} onChange={handleEditChange} placeholder="010-0000-0000" className="flex-1 bg-stone-50 border border-stone-200 rounded-lg p-2.5 text-sm outline-none focus:border-emerald-400 transition-colors" />
                      <a href={`tel:${editStudentModal.student.phone}`} className="p-2.5 bg-emerald-100 text-emerald-600 rounded-lg hover:bg-emerald-200 transition-colors shadow-sm"><Phone size={18} /></a>
                      <a href={`sms:${editStudentModal.student.phone}`} className="p-2.5 bg-amber-100 text-amber-600 rounded-lg hover:bg-amber-200 transition-colors shadow-sm"><MessageCircle size={18} /></a>
                    </div>
                  </div>

                  <div className="col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-stone-600 flex items-center">
                        부모 연락처
                        <span className="ml-1.5 text-[10px] font-extrabold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">
                          {editStudentModal.student.parentsRelation || '모'}
                        </span>
                      </label>
                      <div className="flex space-x-1 bg-stone-100 p-0.5 rounded-lg">
                        {['모', '부', '보호자'].map(rel => (
                          <button
                            key={rel}
                            type="button"
                            onClick={() => setEditStudentModal(prev => ({
                              ...prev,
                              student: { ...prev.student, parentsRelation: rel }
                            }))}
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-md transition-colors ${
                              (editStudentModal.student.parentsRelation || '모') === rel
                                ? 'bg-amber-500 text-white shadow-sm'
                                : 'text-stone-500 hover:text-stone-700'
                            }`}
                          >
                            {rel}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input
                        type="text"
                        name="parentsPhone"
                        value={editStudentModal.student.parentsPhone || ''}
                        onChange={handleEditChange}
                        placeholder="010-0000-0000"
                        className="flex-1 bg-stone-50 border border-stone-200 rounded-lg p-2.5 text-sm outline-none focus:border-emerald-400 transition-colors"
                      />
                      <a href={`tel:${editStudentModal.student.parentsPhone || ''}`} className="p-2.5 bg-emerald-100 text-emerald-600 rounded-lg hover:bg-emerald-200 transition-colors shadow-sm"><Phone size={18} /></a>
                      <a href={`sms:${editStudentModal.student.parentsPhone || ''}`} className="p-2.5 bg-amber-100 text-amber-600 rounded-lg hover:bg-amber-200 transition-colors shadow-sm"><MessageCircle size={18} /></a>
                    </div>
                  </div>

                  <div className="col-span-2 mt-1">
                    <label className="text-xs font-bold text-emerald-700 mb-1 flex items-center bg-emerald-50 py-1.5 px-2 rounded-t-lg border border-emerald-100 border-b-0">
                      <FileText size={14} className="mr-1.5" /> 특이사항 및 기도제목
                    </label>
                    <textarea 
                      name="prayer" 
                      value={editStudentModal.student.prayer || ''} 
                      onChange={handleEditChange} 
                      placeholder="건강 상태, 알레르기, 관심사 또는 기도제목 등을 자유롭게 기록해주세요."
                      className="w-full bg-[#FFFCF9] border border-emerald-100 rounded-b-lg rounded-tr-lg p-3 text-sm h-28 resize-none outline-none focus:border-emerald-400 transition-colors text-stone-700" 
                    />
                  </div>
                </div>
              </div>
              
              <div className="p-4 border-t border-stone-100 bg-stone-50 flex justify-between items-center shrink-0 rounded-b-2xl">
                {editStudentModal.student.status !== '재적제외' && !editStudentModal.isNew && !editStudentModal.student.excludeRequest ? (
                  <button onClick={handleRequestExcludeFromModal} className="text-[10px] text-stone-400 font-bold underline hover:text-rose-500 transition-colors px-2">
                    {userRole === '교사' ? '재적제외 요청' : '재적에서 제외'}
                  </button>
                ) : (
                  <div className="w-20"></div>
                )}
                <div className="flex-1 flex justify-end">
                  <button onClick={saveStudentInfo} className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-600 transition-colors text-white text-sm font-bold rounded-xl shadow-sm">
                    저장하기
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        
        {editDutyModal.isOpen && editDutyModal.duty && (<div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/50 p-4"><div className="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200"><div className="flex justify-between items-center p-4 border-b border-stone-100 bg-white"><h3 className="font-bold text-stone-800 flex items-center text-sm"><Calendar size={18} className="mr-2 text-emerald-500" /> {editDutyModal.duty.date} 순서 변경</h3><button onClick={closeEditDuty} className="text-stone-400"><X size={16} /></button></div><div className="p-5 space-y-4"><div><label className="text-[11px] font-bold text-stone-500 mb-1">기도회 인도</label><select value={editDutyModal.duty.leader} onChange={(e) => setEditDutyModal(p => ({ isOpen: true, duty: { ...p.duty, leader: e.target.value } }))} className="w-full bg-stone-50 border border-stone-200 rounded-lg py-2.5 px-3 text-sm">{teachers.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}</select></div></div><div className="p-4 border-t border-stone-100 bg-[#FFFCF9] flex justify-end space-x-2"><button onClick={closeEditDuty} className="px-4 py-2 bg-white border border-stone-200 text-stone-600 text-xs font-bold rounded-lg">취소</button><button onClick={saveEditDuty} className="px-4 py-2 bg-emerald-500 text-white text-xs font-bold rounded-lg">저장</button></div></div></div>)}

        {bannerModal.isOpen && (
          <div className="fixed inset-0 z-99999 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center p-4 border-b border-stone-100 bg-white">
                <span className={`text-[10px] font-bold px-2 py-1 rounded ${bannerModal.type === 'promo' ? 'bg-emerald-100 text-emerald-600' : 'bg-purple-100 text-purple-600'}`}>
                  {bannerModal.type === 'promo' ? '주요 공지' : '삶의 자리 안내'}
                </span>
                <button onClick={() => setBannerModal({ isOpen: false, type: '', data: null })} className="text-stone-400 bg-stone-100 rounded-full p-1.5 hover:bg-stone-200 transition-colors"><X size={16} /></button>
              </div>
              
              <div className="p-5 overflow-y-auto max-h-[70vh]">
                {bannerModal.type === 'promo' && bannerModal.data && (
                  <>
                    <h3 className="font-extrabold text-stone-800 text-lg mb-2 leading-tight">{bannerModal.data.title}</h3>
                    <div className="flex justify-between text-xs text-stone-400 mb-4 pb-4 border-b border-stone-100">
                      <span>게재 기간</span><span className="font-bold">~ {bannerModal.data.end_date.replace(/-/g, '/')}</span>
                    </div>
                    <p className="text-sm text-stone-700 whitespace-pre-wrap leading-relaxed">{bannerModal.data.content}</p>
                  </>
                )}
                
                {bannerModal.type === 'lifeEvent' && bannerModal.data && (
                  <>
                    <h3 className="font-extrabold text-stone-800 text-lg mb-4 flex items-center"><span className="mr-2">🎂</span> 이번 달 삶의 자리</h3>
                    <div className="space-y-4 text-sm text-stone-700 leading-relaxed">
                      {bannerModal.data.monthBirthdays?.length > 0 && (
                        <div className="bg-purple-50 p-4 rounded-xl border border-purple-100">
                          <p className="font-bold text-purple-800 mb-2">🎉 생일자 명단</p>
                          <p className="text-sm">{bannerModal.data.monthBirthdays.map(s => `${s.name}(${s.group})`).join(', ')}</p>
                        </div>
                      )}
                      {bannerModal.data.eventStudents?.length > 0 && (
                        <div className="bg-stone-50 p-4 rounded-xl border border-stone-100">
                          <p className="font-bold text-stone-800 mb-3">📝 주요 일정 및 시험</p>
                          <div className="space-y-2">
                            {bannerModal.data.eventStudents.map(s => (
                              <p key={s.id} className="text-sm leading-snug">• <span className="font-bold text-stone-800">{s.name}({s.group})</span>: {s.specialEvent}</p>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {confirmDialog.isOpen && (<div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/50 p-4"><div className="bg-white rounded-2xl p-6 shadow-2xl w-full max-w-xs text-center animate-in zoom-in-95 duration-200"><AlertCircle size={40} className="mx-auto text-emerald-500 mb-4" /><p className="text-stone-800 font-bold mb-6">{confirmDialog.message}</p><div className="flex space-x-3"><button onClick={closeConfirm} className="flex-1 bg-stone-100 py-3 rounded-xl font-bold">취소</button><button onClick={executeConfirm} className="flex-1 bg-emerald-500 text-white py-3 rounded-xl font-bold">확인</button></div></div></div>)}
        {toast.isOpen && (<div className="fixed top-4 left-1/2 -translate-x-1/2 z-99999 bg-stone-800/95 text-white px-5 py-3 rounded-full shadow-lg flex items-center animate-in slide-in-from-top-5 fade-in duration-300 min-w-50 justify-center">{toast.type === 'error' ? <AlertCircle size={18} className="mr-2 text-rose-400" /> : <CheckCircle2 size={18} className="mr-2 text-emerald-400" />}<span className="text-sm font-bold">{toast.message}</span></div>)}

        {prayerPopup.isOpen && prayerPopup.student && (
          <div className="fixed inset-0 z-99999 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl p-6 shadow-2xl w-full max-w-sm text-center animate-in zoom-in-95 duration-300">
              <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl">🙏</span>
              </div>
              <h3 className="font-bold text-stone-800 text-lg mb-2">오늘의 중보기도</h3>
              <p className="text-sm text-stone-600 mb-4">
                오늘은 우리 반 <span className="font-bold text-emerald-600">{prayerPopup.student.name}</span> 학생을 위해<br/>마음을 모아주세요.
              </p>
              <div className="bg-[#FFFCF9] p-4 rounded-xl border border-emerald-100 text-left mb-6 shadow-inner">
                <p className="text-xs font-bold text-emerald-700 mb-1 flex items-center"><FileText size={12} className="mr-1"/> 기도제목</p>
                <p className="text-sm text-stone-700 whitespace-pre-wrap leading-relaxed">{prayerPopup.student.prayer}</p>
              </div>
              <button 
                onClick={() => {
                  localStorage.setItem('prayerPopupConfirmedDate', getLocalYYYYMMDD());
                  setPrayerPopup({ isOpen: false, student: null });
                }} 
                className="w-full bg-emerald-500 text-white py-3.5 rounded-xl font-bold shadow-sm hover:bg-emerald-600 transition-colors"
              >
                기도했습니다
              </button>
            </div>
          </div>
        )}

        {showScrollTop && (
          <button 
            onClick={scrollToTop} 
            className="fixed bottom-21.25 right-5 z-999 bg-indigo-500 text-white w-12 h-12 rounded-full shadow-[0_4px_14px_0_rgba(99,102,241,0.39)] border border-indigo-400 flex items-center justify-center animate-in zoom-in-90 fade-in duration-200 hover:bg-indigo-600 hover:scale-105 hover:shadow-xl transition-all"
            title="맨 위로"
          >
            <ChevronUp size={24} strokeWidth={2.5} />
          </button>
        )}

        <DevTalkModal 
          isOpen={devTalkOpen} 
          onClose={() => setDevTalkOpen(false)} 
          currentUser={currentUser} 
          showToast={showToast} 
        />

        <BottomNav 
          currentTab={currentTab} 
          setCurrentTab={setCurrentTab} 
          userRole={userRole} 
          hasNewCommunity={hasNewCommunity}
          hasNewEvent={hasNewEvent}
        />
      </div>
    </div>
  );
}