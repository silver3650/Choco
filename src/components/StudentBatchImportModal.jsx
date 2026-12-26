import React, { useState, useRef } from 'react';
import { X, Upload, Camera, FileSpreadsheet, Sparkles, Check, Trash2, Loader2, AlertCircle } from 'lucide-react';
import * as XLSX from 'xlsx';
import { supabase } from '../supabase';

const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'];
const BAPTISM_OPTIONS = ['미세례', '유아세례', '입교', '세례'];
const RELATION_OPTIONS = ['모', '부', '보호자'];
const GRADE_OPTIONS = ['중1', '중2', '중3', '고1', '고2', '고3'];

const formatPhone = (val) => {
  if (!val) return '';
  const v = String(val).replace(/\D/g, '').slice(0, 11);
  if (v.length > 7) return `${v.slice(0, 3)}-${v.slice(3, 7)}-${v.slice(7)}`;
  if (v.length > 3) return `${v.slice(0, 3)}-${v.slice(3)}`;
  return v;
};

const formatBirth = (val) => {
  if (!val) return '';
  if (typeof val === 'number') {
    // Excel 시리얼 날짜 변환
    const date = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (!isNaN(date)) {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  const v = String(val).replace(/\D/g, '').slice(0, 8);
  if (v.length === 8) return `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
  if (v.length === 6) {
    const yy = parseInt(v.slice(0, 2), 10);
    const prefix = yy >= 50 ? '19' : '20';
    return `${prefix}${v.slice(0, 2)}-${v.slice(2, 4)}-${v.slice(4, 6)}`;
  }
  return String(val).trim();
};

const normalizeBaptism = (val) => {
  const s = String(val || '').trim();
  if (s.includes('유아')) return '유아세례';
  if (s.includes('입교')) return '입교';
  if (s.includes('세례') && !s.includes('미') && !s.includes('무') && !s.includes('안')) return '세례';
  if (s === 'O' || s === 'o' || s === '유' || s === 'Y' || s === '예') return '세례';
  return '미세례';
};

const normalizeRelation = (val) => {
  const s = String(val || '').trim();
  if (s.includes('부') || s.includes('아빠') || s.includes('아버지')) return '부';
  if (s.includes('모') || s.includes('엄마') || s.includes('어머니')) return '모';
  return '모';
};

export default function StudentBatchImportModal({
  isOpen,
  onClose,
  currentUser,
  userRole,
  visibleGroups,
  onImportSuccess,
  showToast,
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [parsedList, setParsedList] = useState([]);
  const [defaultGroup, setDefaultGroup] = useState(
    userRole === '교사' && currentUser?.group ? currentUser.group : (visibleGroups.find(g => g !== '전체') || '1반')
  );
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  if (!isOpen) return null;

  const availableGroups = visibleGroups.filter(g => g !== '전체');

  const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        resolve(result.split(',')[1] || '');
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  // 엑셀 / CSV 파싱
  const parseExcelFile = async (file) => {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });

    if (!rows || rows.length === 0) {
      throw new Error('엑셀 파일에서 학생 데이터를 찾지 못했습니다.');
    }

    const pick = (row, keywords) => {
      const key = Object.keys(row).find(k =>
        keywords.some(kw => k.replace(/\s+/g, '').toLowerCase().includes(kw))
      );
      return key ? row[key] : '';
    };

    const mapped = rows
      .map((row, idx) => {
        const name = String(pick(row, ['이름', '성명', '학생명', 'name'])).trim();
        if (!name) return null;

        const rawGender = String(pick(row, ['성별', 'gender'])).trim();
        const gender = rawGender.includes('여') ? '여' : '남';
        const rawGroup = String(pick(row, ['소속반', '반', '그룹', 'group'])).trim();

        const fatherPhone = pick(row, ['부연락처', '아버지연락처', '아빠연락처', '부전화']);
        const motherPhone = pick(row, ['모연락처', '어머니연락처', '엄마연락처', '모전화']);
        const parentPhoneRaw = pick(row, ['부모연락처', '보호자연락처', '학부모연락처', '부모전화', '보호자전화']);
        const parentRelationRaw = pick(row, ['부모구분', '부/모', '관계', '보호자관계']);

        let parentsPhone = formatPhone(parentPhoneRaw);
        let parentsRelation = normalizeRelation(parentRelationRaw);

        if (!parentsPhone && motherPhone) {
          parentsPhone = formatPhone(motherPhone);
          parentsRelation = '모';
        } else if (!parentsPhone && fatherPhone) {
          parentsPhone = formatPhone(fatherPhone);
          parentsRelation = '부';
        }

        return {
          _id: `row-${Date.now()}-${idx}`,
          selected: true,
          name,
          gender,
          birth: formatBirth(pick(row, ['생년월일', '생일', 'birth'])),
          grade: String(pick(row, ['학년', 'grade'])).trim(),
          school: String(pick(row, ['학교', 'school'])).trim(),
          group: availableGroups.includes(rawGroup) ? rawGroup : defaultGroup,
          phone: formatPhone(pick(row, ['학생연락처', '연락처', '휴대폰', '전화번호', 'phone'])),
          parentsRelation,
          parentsName: String(pick(row, ['부모성함', '보호자명', '학부모', '부모이름'])).trim(),
          parentsPhone,
          baptism: normalizeBaptism(pick(row, ['세례', '입교', 'baptism'])),
          prayer: String(pick(row, ['특이사항', '기도제목', '메모', '비고'])).trim(),
        };
      })
      .filter(Boolean);

    if (mapped.length === 0) {
      throw new Error("엑셀에 '이름'(또는 '성명') 열이 있는지 확인해 주세요.");
    }
    return mapped;
  };

  // 이미지 / PDF Gemini 자동 매핑 파싱 (폴백 체인 + 상세 오류 표시)
  const parseWithGemini = async (file) => {
    const apiKey = (import.meta.env.VITE_GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      throw new Error('VITE_GEMINI_API_KEY가 설정되어 있지 않습니다.');
    }

    const base64Data = await fileToBase64(file);
    const mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

    const prompt = `당신은 교회 주일학교 학생 명단/등록카드 OCR 전문가입니다.
첨부된 이미지 또는 PDF에서 모든 학생의 정보를 추출하여 반드시 순수 JSON 배열만 반환하세요. (마크다운 코드블록 없이 JSON 배열만 출력)
각 학생 객체 형식:
{
  "name": "학생 이름 (필수)",
  "gender": "남 또는 여 (모르면 남)",
  "birth": "YYYY-MM-DD 형식 (모르면 빈 문자열)",
  "grade": "초1~초6, 중1~중3, 고1~고3 등 (모르면 빈 문자열)",
  "school": "학교명 (모르면 빈 문자열)",
  "group": "소속 반 (모르면 빈 문자열)",
  "phone": "학생 휴대폰 번호 010-0000-0000 (모르면 빈 문자열)",
  "parentsRelation": "부, 모, 보호자 중 하나 (아버지/부 연락처면 부, 어머니/모 연락처면 모, 기본값 모)",
  "parentsName": "부모님 성함 (모르면 빈 문자열)",
  "parentsPhone": "부모님 연락처 010-0000-0000 (모르면 빈 문자열)",
  "baptism": "미세례, 유아세례, 입교, 세례 중 하나 (명시 없으면 미세례)",
  "prayer": "특이사항, 알레르기, 기도제목, 메모 등 (모르면 빈 문자열)"
}`;

    const errorLogs = [];

    for (const model of GEMINI_MODELS) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: prompt },
                    { inline_data: { mime_type: mimeType, data: base64Data } },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.1,
                responseMimeType: 'application/json',
              },
            }),
          }
        );

        if (!res.ok) {
          let detail = '';
          try {
            const errJson = await res.json();
            detail = errJson?.error?.message ? ` - ${errJson.error.message}` : '';
          } catch (_) {}
          errorLogs.push(`${model}(${res.status}${detail})`);
          continue;
        }

        const json = await res.json();
        const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = rawText.replace(/```json|```/gi, '').trim();
        const parsed = JSON.parse(cleaned);
        const arr = Array.isArray(parsed) ? parsed : [parsed];

        const mapped = arr
          .filter(item => item && item.name && String(item.name).trim())
          .map((item, idx) => ({
            _id: `ai-${Date.now()}-${idx}`,
            selected: true,
            name: String(item.name).trim(),
            gender: String(item.gender || '').includes('여') ? '여' : '남',
            birth: formatBirth(item.birth),
            grade: String(item.grade || '').trim(),
            school: String(item.school || '').trim(),
            group: availableGroups.includes(item.group) ? item.group : defaultGroup,
            phone: formatPhone(item.phone),
            parentsRelation: normalizeRelation(item.parentsRelation),
            parentsName: String(item.parentsName || '').trim(),
            parentsPhone: formatPhone(item.parentsPhone),
            baptism: normalizeBaptism(item.baptism),
            prayer: String(item.prayer || '').trim(),
          }));

        if (mapped.length === 0) {
          throw new Error('문서에서 학생 정보를 찾지 못했습니다.');
        }
        return mapped;
      } catch (err) {
        errorLogs.push(`${model}: ${err.message}`);
      }
    }

    throw new Error(`분석 실패: ${errorLogs[0] || '알 수 없는 오류'}`);
  };

  const handleFileProcess = async (file) => {
    if (!file) return;
    setErrorMsg('');
    setIsParsing(true);

    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      let results = [];

      if (['xlsx', 'xls', 'csv'].includes(ext)) {
        results = await parseExcelFile(file);
      } else if (['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic'].includes(ext) || file.type.startsWith('image/') || file.type === 'application/pdf') {
        results = await parseWithGemini(file);
      } else {
        throw new Error('지원하지 않는 파일 형식입니다. (엑셀, CSV, PDF, 이미지 지원)');
      }

      setParsedList(prev => [...prev, ...results]);
      showToast(`${results.length}명의 학생 정보를 자동 매핑했습니다.`);
    } catch (err) {
      setErrorMsg(err.message || '파일 처리 중 오류가 발생했습니다.');
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFileProcess(file);
  };

  const updateRow = (rowId, field, value) => {
    let finalVal = value;
    if (field === 'phone' || field === 'parentsPhone') finalVal = formatPhone(value);
    if (field === 'birth') {
      let v = value.replace(/\D/g, '').slice(0, 8);
      if (v.length > 6) finalVal = `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}`;
      else if (v.length > 4) finalVal = `${v.slice(0, 4)}-${v.slice(4)}`;
      else finalVal = v;
    }
    setParsedList(prev => prev.map(item => (item._id === rowId ? { ...item, [field]: finalVal } : item)));
  };

  const removeRow = (rowId) => {
    setParsedList(prev => prev.filter(item => item._id !== rowId));
  };

  const applyDefaultGroupToAll = (newGroup) => {
    setDefaultGroup(newGroup);
    setParsedList(prev => prev.map(item => ({ ...item, group: newGroup })));
  };

  const handleBatchSave = async () => {
    const targets = parsedList.filter(item => item.selected && item.name.trim());
    if (targets.length === 0) {
      showToast('등록할 학생을 선택해 주세요.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const payload = targets.map(item => ({
        church_id: currentUser.churchId,
        name: item.name.trim(),
        gender: item.gender || '남',
        birth: item.birth || '',
        class_name: item.group || defaultGroup,
        grade: item.grade || '',
        school: item.school || '',
        phone: item.phone || '',
        parents_relation: item.parentsRelation || '모',
        parents_name: item.parentsName || '',
        parents_phone: item.parentsPhone || '',
        baptism: item.baptism || '미세례',
        prayer_requests: item.prayer || '',
        status: '재적',
      }));

      const { data, error } = await supabase.from('students').insert(payload).select();
      if (error) {
        console.error('신입생 일괄 등록 오류:', error);
        showToast(`등록 실패: ${error.message}`, 'error');
        return;
      }

      onImportSuccess(data || []);
      showToast(`${(data || []).length}명의 신입생이 일괄 등록되었습니다.`);
      setParsedList([]);
      onClose();
    } catch (err) {
      showToast('저장 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const selectedCount = parsedList.filter(item => item.selected).length;

  return (
    <div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/55 p-3">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200">
        {/* 헤더 */}
        <div className="flex justify-between items-center p-4 border-b border-stone-100 bg-white shrink-0">
          <h3 className="font-bold text-stone-800 flex items-center text-base">
            <Sparkles size={18} className="mr-1.5 text-emerald-500" />
            신입생 자동 매핑 · 일괄 등록
          </h3>
          <button onClick={onClose} className="text-stone-400 bg-stone-100 rounded-full p-1.5 hover:bg-stone-200 transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* 본문 */}
        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          {/* 드래그 앤 드롭 & 업로드 영역 */}
          <div
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-2xl p-4 text-center transition-all ${
              isDragging
                ? 'border-emerald-500 bg-emerald-50'
                : 'border-stone-200 bg-stone-50/70 hover:border-emerald-300'
            }`}
          >
            {isParsing ? (
              <div className="py-6 flex flex-col items-center justify-center space-y-2">
                <Loader2 size={28} className="text-emerald-500 animate-spin" />
                <p className="text-sm font-bold text-stone-700">파일에서 학생 정보를 추출하고 있습니다...</p>
                <p className="text-[11px] text-stone-400">이미지/PDF는 3~10초 정도 걸릴 수 있습니다.</p>
              </div>
            ) : (
              <>
                <div className="w-11 h-11 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-2">
                  <Upload size={20} />
                </div>
                <p className="text-sm font-bold text-stone-800">파일을 여기에 끌어다 놓으세요</p>
                <p className="text-[11px] text-stone-500 mt-1">
                  엑셀(XLSX/CSV), PDF 명단, 등록카드 이미지 지원
                </p>

                <div className="grid grid-cols-2 gap-2 mt-3.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center justify-center py-2.5 px-3 bg-white border border-stone-200 rounded-xl text-xs font-bold text-stone-700 hover:bg-emerald-50 hover:border-emerald-300 transition-colors shadow-sm"
                  >
                    <FileSpreadsheet size={15} className="mr-1.5 text-emerald-600" />
                    파일 선택
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex items-center justify-center py-2.5 px-3 bg-emerald-500 text-white rounded-xl text-xs font-bold hover:bg-emerald-600 transition-colors shadow-sm"
                  >
                    <Camera size={15} className="mr-1.5" />
                    사진 촬영
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.pdf,image/*"
                  onChange={(e) => handleFileProcess(e.target.files?.[0])}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => handleFileProcess(e.target.files?.[0])}
                  className="hidden"
                />
              </>
            )}
          </div>

          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl flex items-start">
              <AlertCircle size={15} className="mr-1.5 mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 추출 결과 미리보기 및 수정 */}
          {parsedList.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-100">
                <span className="text-xs font-bold text-emerald-800">
                  추출된 학생 <span className="text-emerald-600">{parsedList.length}명</span> (선택 {selectedCount}명)
                </span>
                <div className="flex items-center space-x-1.5">
                  <span className="text-[10px] font-bold text-stone-500">반 일괄적용:</span>
                  <select
                    value={defaultGroup}
                    onChange={(e) => applyDefaultGroupToAll(e.target.value)}
                    className="text-xs font-bold bg-white border border-stone-200 rounded-lg px-2 py-1 text-stone-700"
                  >
                    {availableGroups.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
              </div>

              <div className="space-y-2.5">
                {parsedList.map((item) => (
                  <div
                    key={item._id}
                    className={`p-3 rounded-xl border transition-all space-y-2 ${
                      item.selected ? 'bg-white border-emerald-200 shadow-sm' : 'bg-stone-50 border-stone-200 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => updateRow(item._id, 'selected', !item.selected)}
                        className="flex items-center space-x-2"
                      >
                        <div className={`w-4 h-4 rounded border flex items-center justify-center ${item.selected ? 'bg-emerald-500 border-emerald-500' : 'bg-white border-stone-300'}`}>
                          {item.selected && <Check size={12} className="text-white" />}
                        </div>
                        <span className="text-xs font-bold text-stone-500">등록 포함</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRow(item._id)}
                        className="text-stone-400 hover:text-rose-500 p-1"
                        title="행 삭제"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => updateRow(item._id, 'name', e.target.value)}
                        placeholder="이름"
                        className="bg-stone-50 border border-stone-200 rounded-lg px-2 py-1.5 text-xs font-bold text-stone-800"
                      />
                      <select
                        value={item.gender}
                        onChange={(e) => updateRow(item._id, 'gender', e.target.value)}
                        className="bg-stone-50 border border-stone-200 rounded-lg px-2 py-1.5 text-xs font-bold text-stone-700"
                      >
                        <option value="남">남</option>
                        <option value="여">여</option>
                      </select>
                      <select
                        value={item.grade || ''}
                        onChange={(e) => updateRow(item._id, 'grade', e.target.value)}
                        className="bg-stone-50 border border-stone-200 rounded-lg px-2 py-1.5 text-xs font-bold text-stone-700"
                      >
                        <option value="">학년 선택</option>
                        {item.grade && !GRADE_OPTIONS.includes(item.grade) && (
                          <option value={item.grade}>{item.grade}</option>
                        )}
                        {GRADE_OPTIONS.map(g => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="text"
                        value={item.birth}
                        onChange={(e) => updateRow(item._id, 'birth', e.target.value)}
                        placeholder="YYYY-MM-DD"
                        className="bg-stone-50 border border-stone-200 rounded-lg px-2 py-1.5 text-xs text-stone-700"
                      />
                      <select
                        value={item.group}
                        onChange={(e) => updateRow(item._id, 'group', e.target.value)}
                        className="bg-stone-50 border border-stone-200 rounded-lg px-2 py-1.5 text-xs font-bold text-stone-700"
                      >
                        {availableGroups.map(g => <option key={g} value={g}>{g}</option>)}
                      </select>
                      <select
                        value={item.baptism}
                        onChange={(e) => updateRow(item._id, 'baptism', e.target.value)}
                        className="bg-stone-50 border border-stone-200 rounded-lg px-2 py-1.5 text-xs font-bold text-indigo-700"
                      >
                        {BAPTISM_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={item.school}
                        onChange={(e) => updateRow(item._id, 'school', e.target.value)}
                        placeholder="학교명"
                        className="bg-stone-50 border border-stone-200 rounded-lg px-2 py-1.5 text-xs text-stone-700"
                      />
                      <input
                        type="text"
                        value={item.phone}
                        onChange={(e) => updateRow(item._id, 'phone', e.target.value)}
                        placeholder="학생 연락처"
                        className="bg-stone-50 border border-stone-200 rounded-lg px-2 py-1.5 text-xs text-stone-700"
                      />
                    </div>

                    <div className="flex items-center space-x-1.5">
                      <select
                        value={item.parentsRelation}
                        onChange={(e) => updateRow(item._id, 'parentsRelation', e.target.value)}
                        className="w-20 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5 text-xs font-bold text-amber-800 shrink-0"
                      >
                        {RELATION_OPTIONS.map(rel => <option key={rel} value={rel}>{rel}</option>)}
                      </select>
                      <input
                        type="text"
                        value={item.parentsPhone}
                        onChange={(e) => updateRow(item._id, 'parentsPhone', e.target.value)}
                        placeholder="부모 연락처"
                        className="flex-1 bg-stone-50 border border-stone-200 rounded-lg px-2 py-1.5 text-xs text-stone-700"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 하단 버튼 */}
        <div className="p-4 border-t border-stone-100 bg-stone-50 flex space-x-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-3 bg-white border border-stone-200 text-stone-600 text-sm font-bold rounded-xl"
          >
            닫기
          </button>
          <button
            type="button"
            disabled={selectedCount === 0 || isSaving || isParsing}
            onClick={handleBatchSave}
            className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:bg-stone-300 text-white text-sm font-bold rounded-xl shadow-sm transition-colors flex items-center justify-center"
          >
            {isSaving ? <Loader2 size={16} className="animate-spin mr-1.5" /> : null}
            선택한 {selectedCount}명 일괄 등록하기
          </button>
        </div>
      </div>
    </div>
  );
}