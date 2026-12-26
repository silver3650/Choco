import React, { useState, useEffect } from 'react';
import { Settings, Church, MapPin, Save, UserCog, Check, X, Edit, Trash2 } from 'lucide-react';
import { supabase } from '../supabase';

export default function AdminCenter({ 
  currentUser, setCurrentUser, students, setStudents, teachers, setTeachers, 
  pendingTeachers, setPendingTeachers, uniqueGroups, showToast,
  banner, setBanner 
}) {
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

  const [adminView, setAdminView] = useState('stats');
  const [statPeriod, setStatPeriod] = useState('weekly');
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  const [batchGroup, setBatchGroup] = useState('1반');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  
  const [batchFilterGroup, setBatchFilterGroup] = useState('전체');
  const [batchFilterGrade, setBatchFilterGrade] = useState('전체');
  const [batchFilterGender, setBatchFilterGender] = useState('전체');
  
  const [newGroupName, setNewGroupName] = useState('');
  const [addedGroups, setAddedGroups] = useState([]); 
  const [editingTeacher, setEditingTeacher] = useState(null);

  const [attHistory, setAttHistory] = useState([]);

  const [bannerForm, setUpdateBannerForm] = useState({
    title: banner?.title || '',
    content: banner?.content || '',
    start_date: banner?.start_date || getLocalYYYYMMDD(), 
    end_date: banner?.end_date || (() => { const d = getKSTToday(); d.setDate(d.getDate() + 7); return getLocalYYYYMMDD(d); })(),
    bg_color: banner?.bg_color || 'emerald'
  });

  const [customStart, setCustomStart] = useState(() => {
    const d = getKSTToday(); d.setMonth(d.getMonth() - 1); return getLocalYYYYMMDD(d);
  });
  const [customEnd, setCustomEnd] = useState(() => getLocalYYYYMMDD());

  const teacherGroups = teachers.map(t => t.class_name || t.group).filter(Boolean);
  const combinedGroups = [...uniqueGroups, ...teacherGroups, ...addedGroups];

  const sortedGroups = ['전체', ...Array.from(new Set(combinedGroups))
    .filter(g => g !== '전체' && g !== '미정')
    .sort((a, b) => a.localeCompare(b, 'ko-KR'))];

  const sortedTeachers = [...teachers].sort((a, b) => a.name.localeCompare(b.name, 'ko-KR'));

  const gradeOrder = ['유아', '유치', '초1', '초2', '초3', '초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2', '고3', '청년'];
  
  const allAvailableGrades = [
    ...gradeOrder.filter(grade => students.some(s => s.grade === grade)), 
    ...Array.from(new Set(students.map(s => s.grade))).filter(g => g && !gradeOrder.includes(g))
  ];

  const sortedStudents = [...students].sort((a, b) => {
    const idxA = gradeOrder.indexOf(a.grade);
    const idxB = gradeOrder.indexOf(b.grade);
    if (idxA === -1 && idxB === -1) return (a.name || '').localeCompare(b.name || '', 'ko-KR');
    if (idxA === -1) return 1;
    if (idxB === -1) return -1;
    return idxA - idxB;
  });

  const filteredBatchStudents = sortedStudents.filter(s => 
    (batchFilterGroup === '전체' || s.group === batchFilterGroup) &&
    (batchFilterGrade === '전체' || s.grade === batchFilterGrade) &&
    (batchFilterGender === '전체' || s.gender === batchFilterGender)
  );

  // 기간 필터링 + 1,000행 페이지네이션 적용
  useEffect(() => {
    if (adminView !== 'stats' || !students || students.length === 0) return;
    if (statPeriod === 'custom' && (!customStart || !customEnd)) return;

    const fetchHistory = async () => {
      const studentIds = students.map(s => s.id);
      let startDateStr = '';
      let endDateStr = '';

      if (statPeriod === 'weekly') {
        const current = getKSTToday();
        if (current.getDay() !== 0) current.setDate(current.getDate() - current.getDay());
        const start = new Date(current);
        start.setDate(current.getDate() - (4 * 7));
        startDateStr = getLocalYYYYMMDD(start);
        endDateStr = getLocalYYYYMMDD(current);
      } else if (statPeriod === 'monthly') {
        const now = getKSTToday();
        const start = new Date(now.getFullYear(), now.getMonth() - 3, 1);
        const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        startDateStr = getLocalYYYYMMDD(start);
        endDateStr = getLocalYYYYMMDD(end);
      } else if (statPeriod === 'custom') {
        startDateStr = customStart;
        endDateStr = customEnd;
      }

      const pageSize = 1000;
      let allRows = [];
      let from = 0;

      try {
        while (true) {
          let query = supabase
            .from('attendance')
            .select('attendance_date, status, student_id')
            .in('student_id', studentIds)
            .order('attendance_date', { ascending: false })
            .order('student_id', { ascending: true })
            .range(from, from + pageSize - 1);

          if (startDateStr) query = query.gte('attendance_date', startDateStr);
          if (endDateStr) query = query.lte('attendance_date', endDateStr);

          const { data, error } = await query;
          if (error) {
            console.error('관리자 출석 통계 조회 오류:', error);
            break;
          }
          if (!data || data.length === 0) break;

          allRows = allRows.concat(data);
          if (data.length < pageSize) break;
          from += pageSize;
        }

        setAttHistory(allRows);
      } catch (err) {
        console.error('관리자 출석 통계 조회 예외:', err);
      }
    };

    fetchHistory();
  }, [adminView, students, statPeriod, customStart, customEnd, statsRefreshKey]);

  const getWeekOfMonth = (date) => Math.floor((date.getDate() - 1) / 7) + 1;

  const statsData = (() => {
    const today = getKSTToday(); 
    const visibleStudentIds = students.map(s => String(s.id));
    const relevantAttHistory = attHistory.filter(r => visibleStudentIds.includes(String(r.student_id)));
    
    if (statPeriod === 'monthly') {
      let monthStats = [];
      for (let i = 3; i >= 0; i--) {
        const targetDate = new Date(today.getFullYear(), today.getMonth() - i, 1);
        const targetMonth = targetDate.getMonth() + 1;
        const targetYear = targetDate.getFullYear();
        
        const recordsInMonth = relevantAttHistory.filter(r => {
          if (!r.attendance_date) return false;
          const parts = r.attendance_date.substring(0, 10).split('-');
          return parseInt(parts[0], 10) === targetYear && parseInt(parts[1], 10) === targetMonth;
        });
        
        const distinctDates = [...new Set(recordsInMonth.map(r => r.attendance_date.substring(0, 10)))];
        let totalPresent = 0;
        distinctDates.forEach(date => {
          const statusByStudent = {};
          recordsInMonth
            .filter(r => r.attendance_date.substring(0, 10) === date)
            .forEach(r => { statusByStudent[String(r.student_id)] = r.status?.trim(); });
          totalPresent += Object.values(statusByStudent).filter(st => st === '출석').length;
        });
        
        const avgPresent = distinctDates.length > 0 ? Math.round(totalPresent / distinctDates.length) : 0;
        monthStats.push({ label: i === 0 ? '이번 달' : `${i}달 전`, subLabel: '', present: avgPresent, total: students.length });
      }
      return monthStats;
    } 
    
    let dates = [];
    if (statPeriod === 'weekly') {
      let current = new Date(today);
      if (current.getDay() !== 0) current.setDate(current.getDate() - current.getDay());
      for (let i = 4; i >= 0; i--) {
        const d = new Date(current); d.setDate(current.getDate() - (i * 7)); dates.push(d);
      }
    } else if (statPeriod === 'custom') {
      const start = new Date(customStart); const end = new Date(customEnd);
      if (start.getDay() !== 0) start.setDate(start.getDate() + (7 - start.getDay()));
      let current = new Date(start); let safety = 0;
      while(current <= end && safety < 52) {
          dates.push(new Date(current)); current.setDate(current.getDate() + 7); safety++;
      }
    }

    return dates.map(dateObj => {
      const dateStr = getLocalYYYYMMDD(dateObj);
      const month = dateObj.getMonth() + 1;
      const dateNum = dateObj.getDate();
      const weekNum = getWeekOfMonth(dateObj);

      const records = relevantAttHistory.filter(r => r.attendance_date && r.attendance_date.substring(0, 10) === dateStr);
      const statusByStudent = {};
      records.forEach(r => {
        statusByStudent[String(r.student_id)] = r.status?.trim();
      });
      const present = Object.values(statusByStudent).filter(st => st === '출석').length;

      return {
          label: `${month}월${weekNum}주`,
          subLabel: `(${month}/${dateNum})`,
          present: present,
          total: students.length
      };
    });
  })();
  
  const chartHeight = 190; 
  const chartWidth = Math.max(340, statsData.length * 60); 
  const paddingX = 30;
  const paddingY = 45; 
  const innerWidth = chartWidth - paddingX * 2;
  const innerHeight = chartHeight - paddingY * 2;
  const maxVal = Math.max(...statsData.map(d => d.total), students.length, 10); 
  const getX = (index) => paddingX + (index * (innerWidth / (Math.max(statsData.length - 1, 1))));
  const getY = (val) => chartHeight - paddingY - ((val / maxVal) * innerHeight);

  const presentPoints = statsData.map((d, i) => `${getX(i)},${getY(d.present)}`).join(' ');
  const absentPoints = statsData.map((d, i) => `${getX(i)},${getY(d.total - d.present)}`).join(' ');

  const toggleStudentSelection = (id) => setSelectedStudentIds(prev => prev.includes(id) ? prev.filter(studentId => studentId !== id) : [...prev, id]);

  const handleBatchGroupChange = async () => {
    if(selectedStudentIds.length === 0) { showToast("학생을 먼저 선택해주세요.", "error"); return; }
    const { data, error } = await supabase.from('students').update({ class_name: batchGroup }).in('id', selectedStudentIds).select();
    if (error) { showToast("반 배정 업데이트에 실패했습니다.", "error"); return; }
    if (!data || data.length === 0) { alert("RLS 보안 규칙에 의해 업데이트가 차단되었습니다."); return; }

    setStudents(prev => prev.map(s => selectedStudentIds.includes(s.id) ? { ...s, group: batchGroup, class_name: batchGroup } : s));
    setSelectedStudentIds([]);
    showToast(`선택된 ${selectedStudentIds.length}명의 학생이 ${batchGroup}(으)로 이동되었습니다.`);
  };

  // ⭐ [수정] 일괄 진급 (+1학년) & 고3 졸업(재적제외) 자동 처리
  const handleBatchPromote = async () => {
    if (selectedStudentIds.length === 0) {
      showToast("진급할 학생을 먼저 선택해주세요.", "error");
      return;
    }

    const selectedStudents = students.filter(s => selectedStudentIds.includes(s.id));
    const updatesByNextGrade = {};
    const graduatingIds = [];
    const skippedStudents = [];
    const transitionExamples = new Set();

    selectedStudents.forEach(s => {
      if (s.grade === '고3') {
        graduatingIds.push(s.id);
        transitionExamples.add('고3 → 졸업(재적제외)');
        return;
      }

      const idx = gradeOrder.indexOf(s.grade);
      if (idx === -1 || idx >= gradeOrder.length - 1) {
        skippedStudents.push(s.name);
        return;
      }

      const nextGrade = gradeOrder[idx + 1];
      if (!updatesByNextGrade[nextGrade]) updatesByNextGrade[nextGrade] = [];
      updatesByNextGrade[nextGrade].push(s.id);
      transitionExamples.add(`${s.grade} → ${nextGrade}`);
    });

    const promoteCount = selectedStudents.length - skippedStudents.length - graduatingIds.length;
    const totalTargetCount = promoteCount + graduatingIds.length;

    if (totalTargetCount === 0) {
      showToast("진급 가능한 학생이 없습니다. (청년 또는 학년 미상)", "error");
      return;
    }

    const previewText = Array.from(transitionExamples).join(', ');
    const gradNotice = graduatingIds.length > 0
      ? `\n* 고3 ${graduatingIds.length}명은 졸업으로 자동 '재적제외' 처리됩니다.`
      : '';
    const skipNotice = skippedStudents.length > 0
      ? `\n* 제외(${skippedStudents.length}명): ${skippedStudents.join(', ')} (청년/학년 미상)`
      : '';

    if (!window.confirm(`선택한 ${totalTargetCount}명의 학생을 진급(졸업) 처리하시겠습니까?\n[${previewText}]${gradNotice}${skipNotice}`)) {
      return;
    }

    try {
      const tasks = Object.entries(updatesByNextGrade).map(([nextGrade, ids]) =>
        supabase.from('students').update({ grade: nextGrade }).in('id', ids).select()
      );

      if (graduatingIds.length > 0) {
        tasks.push(
          supabase
            .from('students')
            .update({ status: '재적제외', exclude_request: false })
            .in('id', graduatingIds)
            .select()
        );
      }

      const results = await Promise.all(tasks);
      const hasError = results.some(r => r.error);
      if (hasError) {
        showToast("진급 처리 중 오류가 발생했습니다.", "error");
        return;
      }

      const updatedGradeMap = {};
      const graduatedSet = new Set();

      results.forEach(r => {
        (r.data || []).forEach(row => {
          if (row.status === '재적제외') {
            graduatedSet.add(row.id);
          } else {
            updatedGradeMap[row.id] = row.grade;
          }
        });
      });

      const totalUpdated = Object.keys(updatedGradeMap).length + graduatedSet.size;
      if (totalUpdated === 0) {
        alert("RLS 보안 규칙에 의해 업데이트가 차단되었습니다.");
        return;
      }

      setStudents(prev =>
        prev.map(s => {
          if (graduatedSet.has(s.id)) {
            return { ...s, status: '재적제외', excludeRequest: false };
          }
          if (updatedGradeMap[s.id]) {
            return { ...s, grade: updatedGradeMap[s.id] };
          }
          return s;
        })
      );
      setSelectedStudentIds([]);

      if (graduatedSet.size > 0 && Object.keys(updatedGradeMap).length > 0) {
        showToast(`${Object.keys(updatedGradeMap).length}명 진급, 고3 ${graduatedSet.size}명 졸업(재적제외) 처리되었습니다.`);
      } else if (graduatedSet.size > 0) {
        showToast(`고3 ${graduatedSet.size}명이 졸업(재적제외) 처리되었습니다.`);
      } else {
        showToast(`${Object.keys(updatedGradeMap).length}명의 학생이 진급 처리되었습니다.`);
      }
    } catch (err) {
      console.error('일괄 진급 처리 예외:', err);
      showToast("진급 처리 중 오류가 발생했습니다.", "error");
    }
  };

  // ⭐ [신규] 진급 되돌리기 (-1학년) 처리
  const handleBatchDemote = async () => {
    if (selectedStudentIds.length === 0) {
      showToast("학년을 되돌릴 학생을 먼저 선택해주세요.", "error");
      return;
    }

    const selectedStudents = students.filter(s => selectedStudentIds.includes(s.id));
    const updatesByPrevGrade = {};
    const skippedStudents = [];
    const transitionExamples = new Set();

    selectedStudents.forEach(s => {
      const idx = gradeOrder.indexOf(s.grade);
      if (idx <= 0) {
        skippedStudents.push(s.name);
        return;
      }
      const prevGrade = gradeOrder[idx - 1];
      if (!updatesByPrevGrade[prevGrade]) updatesByPrevGrade[prevGrade] = [];
      updatesByPrevGrade[prevGrade].push(s.id);
      transitionExamples.add(`${s.grade} → ${prevGrade}`);
    });

    const targetCount = selectedStudents.length - skippedStudents.length;
    if (targetCount === 0) {
      showToast("되돌릴 수 있는 학생이 없습니다. (유아 또는 학년 미상)", "error");
      return;
    }

    const previewText = Array.from(transitionExamples).join(', ');
    const skipNotice = skippedStudents.length > 0
      ? `\n* 제외(${skippedStudents.length}명): ${skippedStudents.join(', ')} (유아/학년 미상)`
      : '';

    if (!window.confirm(`선택한 ${targetCount}명의 학생을 한 학년 되돌리시겠습니까?\n[${previewText}]${skipNotice}`)) {
      return;
    }

    try {
      const results = await Promise.all(
        Object.entries(updatesByPrevGrade).map(([prevGrade, ids]) =>
          supabase.from('students').update({ grade: prevGrade }).in('id', ids).select()
        )
      );

      const hasError = results.some(r => r.error);
      if (hasError) {
        showToast("학년 되돌리기 중 오류가 발생했습니다.", "error");
        return;
      }

      const updatedMap = {};
      results.forEach(r => {
        (r.data || []).forEach(row => {
          updatedMap[row.id] = row.grade;
        });
      });

      if (Object.keys(updatedMap).length === 0) {
        alert("RLS 보안 규칙에 의해 업데이트가 차단되었습니다.");
        return;
      }

      setStudents(prev =>
        prev.map(s => (updatedMap[s.id] ? { ...s, grade: updatedMap[s.id] } : s))
      );
      setSelectedStudentIds([]);
      showToast(`${Object.keys(updatedMap).length}명의 학생 학년이 한 단계 되돌려졌습니다.`);
    } catch (err) {
      console.error('일괄 학년 되돌리기 예외:', err);
      showToast("학년 되돌리기 중 오류가 발생했습니다.", "error");
    }
  };

  const handleBatchExclude = async () => {
    if(selectedStudentIds.length === 0) { showToast("학생을 먼저 선택해주세요.", "error"); return; }
    
    if(!window.confirm(`선택한 ${selectedStudentIds.length}명의 학생을 모두 '재적제외' 처리하시겠습니까?\n(제외된 학생은 '학생 관리 > 재적 제외' 탭에서 언제든 복구할 수 있습니다.)`)) {
      return;
    }
    
    const { data, error } = await supabase.from('students')
      .update({ status: '재적제외', exclude_request: false })
      .in('id', selectedStudentIds)
      .select();
      
    if (error) { showToast("재적제외 처리에 실패했습니다.", "error"); return; }
    if (!data || data.length === 0) { alert("RLS 보안 규칙에 의해 업데이트가 차단되었습니다."); return; }

    setStudents(prev => prev.map(s => selectedStudentIds.includes(s.id) ? { ...s, status: '재적제외', excludeRequest: false } : s));
    setSelectedStudentIds([]);
    showToast(`선택된 ${selectedStudentIds.length}명의 학생이 일괄 재적제외 처리되었습니다.`);
  };

  const handleAddGroup = async () => {
    const trimmedName = newGroupName.trim();
    if (!trimmedName) return;
    if (sortedGroups.includes(trimmedName)) { showToast("이미 존재하는 반입니다.", "error"); return; }
    const { error } = await supabase.from('teachers').insert([{ church_id: currentUser.churchId, name: '신규담당교사', class_name: trimmedName, role: '교사', phone: '000-0000-0000' }]);
    if (error) { showToast("반 추가에 실패했습니다.", "error"); } 
    else {
      showToast(`'${trimmedName}' 반이 추가되었습니다!`);
      setAddedGroups(prev => [...prev, trimmedName]);
      setNewGroupName('');
      if (batchGroup === '1반' && sortedGroups.length === 1) setBatchGroup(trimmedName);
    }
  };

  const handleSaveTeacherInfo = async () => {
    if (!editingTeacher || !editingTeacher.name.trim()) return;
    const { data, error } = await supabase.from('teachers').update({ 
      name: editingTeacher.name, email: editingTeacher.email, phone: editingTeacher.phone, 
      birth: editingTeacher.birth, role: editingTeacher.role, class_name: editingTeacher.group 
    }).eq('id', editingTeacher.id).select();

    if (error) { showToast("교사 정보 수정에 실패했습니다.", "error"); } 
    else if (!data || data.length === 0) {
      alert("[DB 업데이트 차단됨]\nSupabase RLS 보안 규칙에 의해 다른 교사의 데이터 수정이 차단되었습니다.");
    }
    else {
      showToast(`${editingTeacher.name} 선생님의 프로필이 완벽하게 업데이트되었습니다!`);
      if (setTeachers) { setTeachers(teachers.map(t => t.id === editingTeacher.id ? { ...t, name: editingTeacher.name, email: editingTeacher.email, phone: editingTeacher.phone, birth: editingTeacher.birth, role: editingTeacher.role, group: editingTeacher.group, class_name: editingTeacher.group } : t)); } 
      else { setTimeout(() => window.location.reload(), 1500); }
      setEditingTeacher(null);
    }
  };

  const handleDeleteTeacher = async (e, teacherId, teacherName) => {
    e.stopPropagation(); 
    const confirmDelete = window.confirm(`[경고] ${teacherName} 선생님을 정식 교사 명단에서 완전히 삭제하시겠습니까?`);
    if (!confirmDelete) return;

    const { data, error } = await supabase.from('teachers').delete().eq('id', teacherId).select();
    if (error) { showToast("교사 삭제 중 서버 오류가 발생했습니다.", "error"); } 
    else if (!data || data.length === 0) {
      alert("[DB 삭제 차단됨]\nSupabase RLS 보안 규칙에 의해 데이터 삭제가 차단되었습니다.");
    }
    else { showToast(`${teacherName} 선생님이 명단에서 삭제되었습니다.`); setTeachers(teachers.filter(t => t.id !== teacherId)); }
  };

  const handlePendingChange = (id, field, value) => setPendingTeachers(prev => prev.map(pt => pt.id === id ? { ...pt, [field]: value } : pt));
  
  const handleApproveTeacher = async (teacher) => {
    try {
      const validRoles = ['교사', '부장', '담당목사'];
      const finalRole = validRoles.includes(teacher.role) ? teacher.role : '교사';
      const finalGroup = (teacher.group === '미정' || !teacher.group) ? '전체' : teacher.group;

      const payload = { 
        role: finalRole, 
        class_name: finalGroup 
      };

      const { data, error } = await supabase.from('teachers')
        .update(payload)
        .eq('id', teacher.id)
        .select();

      if (error) { 
        console.error("교사 승인 처리 에러 상세:", error);
        showToast(`승인 처리에 실패했습니다. (${error.message})`, "error"); 
        return;
      } 

      if (!data || data.length === 0) {
        alert(`[DB 업데이트 차단됨]\n${teacher.name} 선생님의 승인이 DB에 저장되지 않았습니다!\n\n원인: Supabase RLS(보안 정책)가 관리자의 승인(UPDATE) 권한을 막고 있습니다.\n해결: Supabase 대시보드 -> Table Editor -> teachers 테이블에서 RLS를 잠시 끄시거나, 인증된 사용자의 UPDATE 정책을 허용해주세요.`);
        return; 
      }

      showToast(`${teacher.name} 선생님이 정식 교사로 승인되었습니다!`);
      const approvedData = data[0]; 
      
      if (setTeachers) setTeachers([...teachers, { ...approvedData, group: approvedData.class_name }]);
      if (setPendingTeachers) setPendingTeachers(prev => prev.filter(pt => pt.id !== teacher.id));
      
    } catch (err) {
      showToast("승인 처리 중 오류가 발생했습니다.", "error");
    }
  };

  const handleRejectPendingTeacher = async (teacherId, teacherName) => {
    const confirmReject = window.confirm(`${teacherName} 선생님의 가입 신청을 거절하고 명단에서 삭제하시겠습니까?`);
    if (!confirmReject) return;

    const { data, error } = await supabase.from('teachers').delete().eq('id', teacherId).select();
    if (error) { showToast("거절 처리 중 오류가 발생했습니다.", "error"); } 
    else if (!data || data.length === 0) {
      alert("[DB 삭제 차단됨]\nSupabase RLS 보안 규칙에 의해 데이터 삭제가 차단되었습니다.");
    }
    else { showToast(`${teacherName} 선생님의 가입이 거절되었습니다.`); setPendingTeachers(pendingTeachers.filter(pt => pt.id !== teacherId)); }
  };

  const handleSaveChurchSettings = async () => {
    const { error } = await supabase.from('churches').update({ name: currentUser.churchName, dept: currentUser.deptName, pastor_name: currentUser.pastorName, address: currentUser.address, logo: currentUser.logo }).eq('id', currentUser.churchId);
    if (error) { showToast("교회 설정 저장에 실패했습니다. (서버 오류)", "error"); } 
    else { showToast("교회 설정이 성공적으로 저장 및 반영되었습니다!"); }
  };

  const handleSaveBanner = async () => {
    if (!bannerForm.title.trim()) return showToast("배너 제목을 입력해 주세요.", "error");
    
    const payload = {
      church_id: currentUser.churchId,
      title: bannerForm.title,
      content: bannerForm.content,
      start_date: bannerForm.start_date,
      end_date: bannerForm.end_date,
      bg_color: bannerForm.bg_color
    };

    let error = null;
    let data = null;
    
    if (banner?.id) {
      const res = await supabase.from('church_banners').update(payload).eq('id', banner.id).select();
      error = res.error; data = res.data;
    } else {
      const res = await supabase.from('church_banners').insert([payload]).select();
      error = res.error; data = res.data;
    }

    if (error) {
      showToast("배너 저장에 실패했습니다.", "error");
    } else {
      showToast("상단 공지 배너가 성공적으로 반영되었습니다!");
      if (data && data.length > 0) setBanner(data[0]);
    }
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex justify-between items-center mb-2"><h2 className="text-lg font-bold text-stone-800 flex items-center"><Settings size={18} className="mr-1.5 text-emerald-500"/>관리자 센터</h2></div>
      <div className="flex bg-stone-200 p-1 rounded-xl mb-4 text-center overflow-x-auto hide-scrollbar">
        <button onClick={() => setAdminView('stats')} className={`whitespace-nowrap px-3 py-2 text-xs font-bold rounded-lg transition-colors flex-1 ${adminView === 'stats' ? 'bg-white text-emerald-600 shadow-sm' : 'text-stone-500'}`}>출석 통계</button>
        <button onClick={() => setAdminView('teachers')} className={`whitespace-nowrap px-3 py-2 text-xs font-bold rounded-lg transition-colors flex-1 ${adminView === 'teachers' ? 'bg-white text-emerald-600 shadow-sm' : 'text-stone-500'}`}>교사/반 관리</button>
        <button onClick={() => setAdminView('settings')} className={`whitespace-nowrap px-3 py-2 text-xs font-bold rounded-lg transition-colors flex-1 ${adminView === 'settings' ? 'bg-white text-emerald-600 shadow-sm' : 'text-stone-500'}`}>교회 설정</button>
      </div>

      {adminView === 'settings' && (
        <div className="space-y-4 animate-in fade-in">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-stone-100">
            <h3 className="font-bold text-stone-800 mb-4 flex items-center"><Church size={16} className="mr-2 text-emerald-400"/> 교회 정보 편집</h3>
            <div className="space-y-4">
              <div><label className="block text-xs font-bold text-stone-700 mb-1">교회 로고 (이미지 주소 URL)</label><input type="text" value={currentUser.logo || ''} onChange={e => setCurrentUser({...currentUser, logo: e.target.value})} className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2.5 text-sm" /></div>
              <div><label className="block text-xs font-bold text-stone-700 mb-1">교회 이름</label><input type="text" value={currentUser.churchName} onChange={e => setCurrentUser({...currentUser, churchName: e.target.value})} className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2.5 text-sm" /></div>
              <div><label className="block text-xs font-bold text-stone-700 mb-1">부서 이름</label><input type="text" value={currentUser.deptName} onChange={e => setCurrentUser({...currentUser, deptName: e.target.value})} className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2.5 text-sm" /></div>
              <div><label className="block text-xs font-bold text-stone-700 mb-1">담당 사역자</label><input type="text" value={currentUser.pastorName || ''} onChange={e => setCurrentUser({...currentUser, pastorName: e.target.value})} placeholder="이름을 입력하세요" className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2.5 text-sm" /></div>
              <div><label className="block text-xs font-bold text-stone-700 mb-1">교회 주소</label><div className="flex"><div className="bg-stone-100 border border-stone-200 border-r-0 rounded-l-lg px-3 flex items-center justify-center"><MapPin size={16} className="text-stone-400"/></div><input type="text" value={currentUser.address || ''} onChange={e => setCurrentUser({...currentUser, address: e.target.value})} className="w-full bg-stone-50 border border-stone-200 rounded-r-lg px-3 py-2.5 text-sm" /></div></div>
              <div className="pt-2"><button onClick={handleSaveChurchSettings} className="w-full bg-emerald-500 text-white font-bold py-3 rounded-xl text-sm hover:bg-emerald-600 transition-colors"><Save size={16} className="mr-2 inline" /> 변경사항 저장</button></div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl shadow-sm border border-stone-100">
            <h3 className="font-bold text-stone-800 mb-4 flex items-center">
              <span className="text-emerald-500 mr-2 text-lg">📢</span> 홈화면 상단 홍보 배너 설정
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">배너 제목</label>
                <input type="text" placeholder="예: 2026 청소년부 여름 수련회" value={bannerForm.title} onChange={e => setUpdateBannerForm({...bannerForm, title: e.target.value})} className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-emerald-400" />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">상세 안내 내용 (문자 입력)</label>
                <textarea placeholder="예: 일시: 8/3~5&#10;장소: 은혜수양관&#10;회비: 3만원 (문의: 각 반 담임교사)" value={bannerForm.content} onChange={e => setUpdateBannerForm({...bannerForm, content: e.target.value})} className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm h-24 resize-none leading-relaxed focus:outline-none focus:ring-1 focus:ring-emerald-400" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">게재 시작일</label>
                  <input type="date" value={bannerForm.start_date} onChange={e => setUpdateBannerForm({...bannerForm, start_date: e.target.value})} className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-xs font-bold text-stone-600 focus:outline-none focus:ring-1 focus:ring-emerald-400" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">게재 종료일</label>
                  <input type="date" value={bannerForm.end_date} onChange={e => setUpdateBannerForm({...bannerForm, end_date: e.target.value})} className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-xs font-bold text-stone-600 focus:outline-none focus:ring-1 focus:ring-emerald-400" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">배너 배경색 테마 선택</label>
                <div className="grid grid-cols-4 gap-2 text-center">
                  {['emerald', 'amber', 'rose', 'indigo'].map(color => (
                    <button
                      key={color} type="button" onClick={() => setUpdateBannerForm({...bannerForm, bg_color: color})}
                      className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                        bannerForm.bg_color === color ? 'ring-2 ring-stone-800 border-transparent text-white shadow-md' : 'bg-stone-50 border-stone-200 text-stone-600'
                      } ${
                        color === 'emerald' ? 'bg-emerald-500 text-white' :
                        color === 'amber' ? 'bg-amber-500 text-white' :
                        color === 'rose' ? 'bg-rose-500 text-white' : 'bg-indigo-500 text-white'
                      }`}
                    >
                      {color === 'emerald' ? '초록' : color === 'amber' ? '주황' : color === 'rose' ? '빨강' : '보라'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="pt-2">
                <button onClick={handleSaveBanner} className="w-full bg-stone-800 text-white font-bold py-3 rounded-xl text-sm hover:bg-stone-700 transition-colors shadow-sm">
                  배너 광고 저장 및 즉시 배포
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {adminView === 'stats' && (
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-stone-100">
          <div className="mb-4">
            <h3 className="font-bold text-stone-800 mb-3">출석 현황 추이</h3>
            <div className="flex bg-stone-100 p-1 rounded-lg w-full">
              <button onClick={() => setStatPeriod('weekly')} className={`flex-1 py-1 text-xs rounded-md font-bold ${statPeriod === 'weekly' ? 'bg-white shadow text-emerald-600' : 'text-stone-500'}`}>주별</button>
              <button onClick={() => setStatPeriod('monthly')} className={`flex-1 py-1 text-xs rounded-md font-bold ${statPeriod === 'monthly' ? 'bg-white shadow text-emerald-600' : 'text-stone-500'}`}>월별(평균)</button>
              <button onClick={() => setStatPeriod('custom')} className={`flex-1 py-1 text-xs rounded-md font-bold ${statPeriod === 'custom' ? 'bg-white shadow text-emerald-600' : 'text-stone-500'}`}>기간별</button>
            </div>
          </div>
          {statPeriod === 'custom' && (
            <div className="mb-4 p-3 bg-emerald-50/50 border border-emerald-100 rounded-xl flex items-center justify-between">
              <div className="flex items-center space-x-2 text-xs">
                <input type="date" value={customStart} onChange={e => setCustomStart(e.target.value)} className="bg-white border rounded p-1" />
                <span>~</span>
                <input type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)} className="bg-white border rounded p-1" />
              </div>
              <button
                type="button"
                onClick={() => setStatsRefreshKey(prev => prev + 1)}
                className="bg-emerald-500 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg hover:bg-emerald-600 transition-colors"
              >
                조회
              </button>
            </div>
          )}
          <div className="mt-4 border border-stone-100 rounded-xl bg-[#FFFCF9] pt-4 overflow-hidden relative">
            <div className="flex justify-end space-x-3 mb-2 text-[10px] font-bold text-stone-400 px-4"><span className="flex items-center"><div className="w-2 h-2 bg-emerald-500 rounded-full mr-1"></div>출석</span><span className="flex items-center"><div className="w-2 h-2 bg-rose-400 rounded-full mr-1"></div>결석</span></div>
            
            {statsData.length === 0 ? (
              <div className="flex items-center justify-center h-24 text-xs text-stone-400">데이터가 없습니다.</div>
            ) : (
              <div className="w-full pb-2 overflow-x-auto hide-scrollbar scroll-smooth">
                <svg width="100%" height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`} preserveAspectRatio="xMidYMid meet" className="w-full min-w-max">
                  <line x1={paddingX} y1={getY(maxVal)} x2={chartWidth - paddingX} y2={getY(maxVal)} stroke="#e7e5e4" strokeDasharray="3 3" />
                  <line x1={paddingX} y1={getY(maxVal/2)} x2={chartWidth - paddingX} y2={getY(maxVal/2)} stroke="#e7e5e4" strokeDasharray="3 3" />
                  <line x1={paddingX} y1={getY(0)} x2={chartWidth - paddingX} y2={getY(0)} stroke="#e7e5e4" />
                  <polyline points={presentPoints} fill="none" stroke="#10b981" strokeWidth="3" />
                  <polyline points={absentPoints} fill="none" stroke="#fb7185" strokeWidth="2" strokeDasharray="4 2" />
                  {statsData.map((d, i) => {
                    const px = getX(i); const py = getY(d.present); const ay = getY(d.total - d.present); const pct = d.total === 0 ? 0 : Math.round((d.present / d.total) * 100);
                    return (
                      <g key={i}>
                        <text x={px} y={chartHeight - 22} textAnchor="middle" fontSize="10" fill="#78716c" fontWeight="bold">{d.label}</text>
                        {d.subLabel && <text x={px} y={chartHeight - 10} textAnchor="middle" fontSize="9" fill="#a8a29e">{d.subLabel}</text>}
                        <circle cx={px} cy={ay} r="4" fill="#fff" stroke="#fb7185" strokeWidth="2" />
                        <text x={px} y={ay + 16} textAnchor="middle" fontSize="10" fill="#e11d48" fontWeight="bold">{d.total - d.present}명</text>
                        <circle cx={px} cy={py} r="5" fill="#fff" stroke="#10b981" strokeWidth="2.5" />
                        <text x={px} y={py - 16} textAnchor="middle" fontSize="12" fill="#047857" fontWeight="bold">{d.present}명</text>
                        <text x={px} y={py - 6} textAnchor="middle" fontSize="9" fill="#34d399">({pct}%)</text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>
        </div>
      )}

      {adminView === 'teachers' && (
        <div className="space-y-4">
           <div className="bg-white p-4 rounded-xl shadow-sm border border-stone-100 mb-4">
             <h3 className="font-bold text-stone-800 text-sm mb-3">새로운 반 추가</h3>
             <div className="flex space-x-2"><input type="text" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} placeholder="예: 고3부, 부장" className="flex-1 bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm" /><button onClick={handleAddGroup} className="bg-emerald-500 text-white px-4 rounded-lg text-xs font-bold">추가</button></div>
             <div className="flex flex-wrap gap-2 mt-3">{sortedGroups.filter(g => g !== '전체').map(g => <span key={g} className="text-xs bg-stone-100 text-stone-600 px-2 py-1 rounded-md font-bold">{g}</span>)}</div>
           </div>

           <div className="bg-white p-4 rounded-xl shadow-sm border border-stone-100">
             <div className="flex flex-col space-y-3 mb-4">
               <div className="flex justify-between items-center">
                 <h3 className="font-bold text-stone-800 text-sm">학생 반 배정 · 일괄 진급 관리</h3>
                 <button 
                   onClick={() => {
                     const filteredIds = filteredBatchStudents.map(s => s.id);
                     const allSelected = filteredIds.length > 0 && filteredIds.every(id => selectedStudentIds.includes(id));
                     if (allSelected) {
                       setSelectedStudentIds(prev => prev.filter(id => !filteredIds.includes(id)));
                     } else {
                       setSelectedStudentIds(prev => [...new Set([...prev, ...filteredIds])]);
                     }
                   }}
                   className="text-[10px] bg-stone-100 text-stone-600 px-2 py-1 rounded-md font-bold hover:bg-stone-200 transition-colors shadow-sm"
                 >
                   현재 화면 전체 선택
                 </button>
               </div>
               <div className="flex space-x-2">
                 <select value={batchFilterGroup} onChange={(e) => setBatchFilterGroup(e.target.value)} className="flex-1 text-[11px] font-bold bg-stone-50 border border-stone-200 rounded-lg p-1.5 text-stone-700 focus:ring-1 focus:ring-emerald-400 outline-none">
                   {sortedGroups.map(g => <option key={g} value={g}>{g === '전체' ? '모든 반' : `${g}`}</option>)}
                 </select>
                 <select value={batchFilterGrade} onChange={(e) => setBatchFilterGrade(e.target.value)} className="flex-1 text-[11px] font-bold bg-stone-50 border border-stone-200 rounded-lg p-1.5 text-stone-700 focus:ring-1 focus:ring-emerald-400 outline-none">
                   <option value="전체">모든 학년</option>
                   {allAvailableGrades.map(g => <option key={g} value={g}>{g}</option>)}
                 </select>
                 <select value={batchFilterGender} onChange={(e) => setBatchFilterGender(e.target.value)} className="flex-1 text-[11px] font-bold bg-stone-50 border border-stone-200 rounded-lg p-1.5 text-stone-700 focus:ring-1 focus:ring-emerald-400 outline-none">
                   <option value="전체">모든 성별</option>
                   <option value="남">남</option>
                   <option value="여">여</option>
                 </select>
               </div>
             </div>
             
             {selectedStudentIds.length > 0 && (
               <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-100 mb-3 space-y-2">
                 <div className="flex items-center justify-between">
                   <span className="text-xs font-bold text-emerald-700">{selectedStudentIds.length}명 선택됨</span>
                   <button
                     type="button"
                     onClick={() => setSelectedStudentIds([])}
                     className="text-[10px] text-stone-500 underline hover:text-stone-700"
                   >
                     선택 해제
                   </button>
                 </div>
                 <div className="flex flex-wrap items-center gap-1.5">
                   <select value={batchGroup} onChange={(e) => setBatchGroup(e.target.value)} className="text-xs font-bold bg-white border border-stone-200 rounded-md py-1.5 px-2">
                     {sortedGroups.filter(g => g !== '전체').map(g => <option key={g} value={g}>{g}</option>)}
                   </select>
                   <button onClick={handleBatchGroupChange} className="bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold px-2.5 py-1.5 rounded-md transition-colors">반 이동</button>
                   <button onClick={handleBatchPromote} className="bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold px-2.5 py-1.5 rounded-md transition-colors">일괄 진급 (+1)</button>
                   <button onClick={handleBatchDemote} className="bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold px-2.5 py-1.5 rounded-md transition-colors">진급 되돌리기 (-1)</button>
                   <button onClick={handleBatchExclude} className="bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold px-2.5 py-1.5 rounded-md transition-colors">일괄 제외</button>
                 </div>
               </div>
             )}
             
             <div className="border border-stone-100 rounded-lg overflow-hidden max-h-60 overflow-y-auto">
               {filteredBatchStudents.length === 0 ? (
                 <div className="p-4 text-center text-xs text-stone-400">조건에 맞는 학생이 없습니다.</div>
               ) : (
                 filteredBatchStudents.map(student => (
                   <div key={`batch-${student.id}`} onClick={() => toggleStudentSelection(student.id)} className={`flex items-center p-3 border-b border-stone-100 cursor-pointer ${selectedStudentIds.includes(student.id) ? 'bg-emerald-50/50' : 'hover:bg-[#FFFCF9]'}`}>
                     <div className={`w-4 h-4 rounded-sm border mr-3 flex items-center justify-center ${selectedStudentIds.includes(student.id) ? 'bg-emerald-500 border-emerald-500' : 'bg-white border-stone-300'}`}>{selectedStudentIds.includes(student.id) && <Check size={12} className="text-white" />}</div>
                     <div className="flex-1">
                       <p className="text-sm font-bold text-stone-800">
                         {student.name} {student.gender && <span className="text-[10px] text-stone-400 font-normal ml-0.5">({student.gender})</span>}
                       </p>
                       <p className="text-[10px] text-stone-500">
                         <span className="font-bold text-indigo-600">{student.grade || '학년 미상'}</span> • 현재: <span className="font-bold text-sky-600">{student.group}</span>
                       </p>
                     </div>
                   </div>
                 ))
               )}
             </div>
           </div>

          {pendingTeachers && pendingTeachers.length > 0 && (
            <div className="bg-amber-50 p-4 rounded-xl shadow-sm border border-amber-100 mb-4 animate-in fade-in">
              <h3 className="font-bold text-amber-800 text-sm mb-3">승인 대기중인 교사 ({pendingTeachers.length})</h3>
              {pendingTeachers.map(pt => (
                <div key={pt.id} className="bg-white p-3 rounded-lg border border-amber-200 flex flex-col space-y-3 mb-3">
                  <div className="flex justify-between items-center"><div><p className="text-sm font-bold text-stone-800">{pt.name}</p><p className="text-[10px] text-stone-500">{pt.email} • {pt.date}</p></div><span className="text-[10px] bg-amber-100 text-amber-700 px-2 py-1 rounded font-bold">가입대기</span></div>
                  <div className="flex space-x-2">
                    <select value={['교사', '부장', '담당목사'].includes(pt.role) ? pt.role : '교사'} onChange={(e) => handlePendingChange(pt.id, 'role', e.target.value)} className="flex-1 text-xs font-bold border rounded p-1.5"><option value="교사">교사</option><option value="부장">부장</option><option value="담당목사">담당목사</option></select>
                    <select value={pt.group === '미정' || !pt.group ? '전체' : pt.group} onChange={(e) => handlePendingChange(pt.id, 'group', e.target.value)} className="flex-1 text-xs font-bold border rounded p-1.5">
                      {sortedGroups.map(g => <option key={g} value={g}>{g}</option>)}
                    </select>
                    <button onClick={() => handleApproveTeacher(pt)} className="bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded">승인</button>
                    <button onClick={() => handleRejectPendingTeacher(pt.id, pt.name)} className="bg-rose-500 text-white text-xs font-bold px-3 py-1.5 rounded">거절</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-between items-center mb-2 mt-6"><span className="text-sm font-bold text-stone-800">정식 등록 교사 ({teachers.length}명)</span></div>
          {sortedTeachers.map(teacher => (
            <div key={teacher.id} onClick={() => setEditingTeacher({...teacher})} className="bg-white p-4 rounded-xl shadow-sm border border-stone-100 flex justify-between items-center cursor-pointer hover:border-emerald-200">
              <div className="flex items-center"><div className="w-10 h-10 bg-sky-50 rounded-full flex items-center justify-center text-sky-600 mr-3"><UserCog size={20} /></div><div><h3 className="font-bold text-stone-800">{teacher.name} <span className="text-xs font-normal text-stone-400 ml-1">{teacher.group}</span></h3><p className="text-[10px] text-stone-500">{teacher.email || teacher.phone || '연락처 미입력'}</p></div></div>
              <div className="flex items-center">
                <div className="text-xs font-bold px-2 py-1 bg-stone-100 text-stone-600 rounded-md mr-2">{teacher.role}</div>
                <Edit size={14} className="text-stone-400 mr-2" />
                <button onClick={(e) => handleDeleteTeacher(e, teacher.id, teacher.name)} className="text-rose-400 p-1.5 hover:bg-rose-50 rounded transition-colors" title="교사 삭제">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editingTeacher && (
        <div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center p-4 border-b border-stone-100"><h3 className="font-bold text-stone-800 flex items-center text-sm"><UserCog size={18} className="mr-2 text-emerald-500" /> 교사 상세 프로필 설정</h3><button onClick={() => setEditingTeacher(null)} className="text-stone-400"><X size={16} /></button></div>
            <div className="p-5 space-y-4">
              <div><label className="block text-xs font-bold text-stone-600 mb-1">교사 이름</label><input type="text" value={editingTeacher.name} onChange={(e) => setEditingTeacher({...editingTeacher, name: e.target.value})} className="w-full border rounded-lg p-2.5 text-sm" /></div>
              <div><label className="block text-xs font-bold text-stone-600 mb-1">이메일 계정 (로그인 시 사용)</label><input type="email" value={editingTeacher.email || ''} onChange={(e) => setEditingTeacher({...editingTeacher, email: e.target.value})} placeholder="user@church.com" className="w-full border rounded-lg p-2.5 text-sm" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs font-bold text-stone-600 mb-1">연락처</label><input type="text" value={editingTeacher.phone || ''} onChange={(e) => setEditingTeacher({...editingTeacher, phone: e.target.value})} className="w-full border rounded-lg p-2.5 text-sm" /></div>
                <div><label className="block text-xs font-bold text-stone-600 mb-1">생년월일</label><input type="text" value={editingTeacher.birth || ''} onChange={(e) => setEditingTeacher({...editingTeacher, birth: e.target.value})} className="w-full border rounded-lg p-2.5 text-sm" /></div>
              </div>
              <div><label className="block text-xs font-bold text-stone-600 mb-1">직분 (역할 변경)</label><select value={editingTeacher.role} onChange={(e) => setEditingTeacher({...editingTeacher, role: e.target.value})} className="w-full border rounded-lg p-2.5 text-sm"><option value="교사">교사</option><option value="부장">부장</option><option value="담당목사">담당목사</option></select></div>
              <div><label className="block text-xs font-bold text-stone-600 mb-1">담당 반 지정 (매칭)</label><select value={editingTeacher.group} onChange={(e) => setEditingTeacher({...editingTeacher, group: e.target.value})} className="w-full border rounded-lg p-2.5 text-sm">{sortedGroups.map(g => <option key={g} value={g}>{g}</option>)}</select></div>
            </div>
            <div className="p-4 border-t border-stone-100 flex justify-end space-x-2"><button onClick={() => setEditingTeacher(null)} className="px-4 py-2 border rounded-lg text-xs font-bold">취소</button><button onClick={handleSaveTeacherInfo} className="px-4 py-2 bg-emerald-500 text-white rounded-lg text-xs font-bold">저장 및 반영</button></div>
          </div>
        </div>
      )}
    </div>
  );
}