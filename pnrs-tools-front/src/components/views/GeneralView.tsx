// src/components/views/GeneralView.tsx
import { useState, useEffect, useCallback } from 'react';
import { FlightType, Segment, PnrRecord } from '../../types/index.ts';
import { useSegments } from '../../hooks/useSegments.ts';
import { useToast } from '../../hooks/useToast.ts';
import { useVpnStatus } from '../../hooks/useVpnStatus.ts';
import { fetchRecords, saveRecord, updateRecord, callMockInt, callMockPre, callDisruption } from '../../services/api.ts';

// Componentes comunes reutilizados
import FlightTypeSelector from '../common/FlightTypeSelector.tsx';
//import VpnStatusBadge from '../common/VpnStatusBadge.tsx';
import { VpnStatusBadge } from '../common/VpnStatusBadge';
import ConsoleLog from '../common/ConsoleLog.tsx';
import SegmentForm from '../common/SegmentForm.tsx';
import RecordSelector from '../common/RecordSelector.tsx';
import ConfirmModal from '../common/ConfirmModal.tsx';
import { Toast } from '../common/Toast.tsx';

interface GeneralViewProps {
  openModal: (title: string, message: string) => void;
}

interface FlightDetails {
  origin: string;
  destination: string;
  flightNumber: string;
  date: string;
  returnDate?: string;
  departureTime: string;
  arrivalTime: string;
  bookingClass: string;
}

interface BackendStepLog {
  step: string;
  method: string;
  url: string;
  requestBody?: string;
  status?: number;
  success: boolean;
  error?: string;
  responseData?: string;
}

const getCurrentTimestamp = () => new Date().toLocaleTimeString();
type LogType = 'info' | 'error' | 'success' | 'response';
const STATUS_OPTIONS = ['FREE', 'IN_USED', 'UTILIZED', 'BURNED', 'EXPIRED'];

export default function GeneralView({ openModal }: GeneralViewProps) {
  // ==================== ESTADO GLOBAL ====================
  const [flightType, setFlightType] = useState<FlightType>('one-way');
  const { segments, updateSegment, addSegment, setSegmentsFromRecord, resetSegments } = useSegments(flightType);

  // Datos maestros
  const [pnr, setPnr] = useState('');
  const [lastName, setLastName] = useState('');
  const [isAmadeus, setIsAmadeus] = useState(false);

  // Registros existentes (ABM)
  const [records, setRecords] = useState<PnrRecord[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState('');

  // Modo edición
  const [isEditing, setIsEditing] = useState(false);
  const [hasUnsaved, setHasUnsaved] = useState(false);

  // Logs de la terminal
  const [logs, setLogs] = useState<{ timestamp: string; message: string; type: LogType }[]>([]);

  // Estado de generación
  const [isRunning, setIsRunning] = useState(false);
  const [generatedPnr, setGeneratedPnr] = useState<string | null>(null);
  const [generatedFlight, setGeneratedFlight] = useState<FlightDetails | null>(null);

  // Estado de disrupciones
  const [dataPrepared, setDataPrepared] = useState(false);
  const [mockExecuted, setMockExecuted] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Modales de confirmación
  const [prepareConfirm, setPrepareConfirm] = useState<{ isOpen: boolean; segmentIndex: number }>({
    isOpen: false,
    segmentIndex: 0,
  });

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {} });

  // Formulario de generación
  const [form, setForm] = useState({
    origen: '',
    destino: '',
    fecha: '',
    fechaRegreso: '',
    environment: 'INT',
    nombre: 'AUTOMATION',
    apellido: 'TEST',
    mail: 'cont.aadelavega.test01@iberia.es',
    telefono: '600100200',
  });

  // Hooks
  const { toastMessage, showToast } = useToast();
  const { vpnConnected } = useVpnStatus();

  // ==================== UTILIDADES ====================
  const addLog = useCallback((message: string, type:  LogType = 'info') => {
    setLogs(prev => [...prev, { timestamp: new Date().toLocaleTimeString(), message, type }]);
  }, []);

  const clearLogs = () => setLogs([]);

  const formatBackendLog = (log: Record<string, unknown>, msgType: 'info' | 'success' | 'error' | 'response'): string => {
    let msg = `[${log.step}] ➔ Método: ${log.method}\nURL: ${log.url}\n`;
    if (log.status) msg += `STATUS HTTP: ${log.status}\n`;
    if (log.requestBody) msg += `--- REQUEST ---\n${log.requestBody}\n`;
    if (log.responseData) msg += `--- RESPONSE ---\n${log.responseData}\n`;
    if (log.error) msg += `❌ ERROR: ${log.error}\n`;
    msg += `====================================================================`;
    return msg;
  };

  // ==================== CARGA DE REGISTROS ====================
  const loadRecords = useCallback(async () => {
    try {
      const data = await fetchRecords(flightType);
      setRecords(data);
    } catch (err) {
      console.error(err);
    }
  }, [flightType]);
/*
  useEffect(() => {
    loadRecords();
  }, [flightType, loadRecords]);

  // Resetear estado de disrupciones al cambiar de registro
  useEffect(() => {
    setDataPrepared(false);
    setMockExecuted(false);
    setSelectedIndex(0);
  }, [selectedRecordId]);
*/

  // CORRECCIÓN : useEffect simplificado para evitar advertencias de cascada
  useEffect(() => {
    let isMounted = true;
    const fetchData = async () => {
      try {
        const data = await fetchRecords(flightType);
        if (isMounted) setRecords(data);
      } catch (err) {
        console.error(err);
      }
    };
    fetchData();
    return () => { isMounted = false; };
  }, [flightType]);

  // ==================== FORMULARIO ====================
  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    const newValue = (name === 'origen' || name === 'destino') ? value.toUpperCase() : value;
    setForm({ ...form, [name]: newValue });
    // Si estamos editando, marcar como no guardado
    if (isEditing) setHasUnsaved(true);
  };

  // ==================== GENERACIÓN DE PNR ====================
  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.origen || !form.destino || !form.fecha) {
      openModal('Campos incompletos', 'Por favor, rellena Origen, Destino y Fecha.');
      return;
    }
    if (flightType === 'round-trip' && !form.fechaRegreso) {
      openModal('Campos incompletos', 'Selecciona Fecha de Regreso para Ida y Vuelta.');
      return;
    }

    setIsRunning(true);
    setGeneratedPnr(null);
    setGeneratedFlight(null);
    setLogs([]);

    // FLUJO ROUND-TRIP
    if (flightType === 'round-trip') {
      addLog('[ROUND TRIP SERVICE] POST /api/ndc/round-trip', 'info');
      const payload = {
        origin: form.origen,
        destination: form.destino,
        departureDate: form.fecha,
        returnDate: form.fechaRegreso,
        environment: form.environment,
        passenger: {
          firstName: form.nombre,
          lastName: form.apellido,
          email: form.mail,
          phone: form.telefono,
        },
      };
      try {
        const response = await fetch('http://localhost:3000/api/ndc/round-trip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await response.json();
        if (!response.ok || data.status === 'ERROR') throw new Error(data.message || 'Error Round-Trip');
        addLog(`✅ PNR Round-Trip generado: ${data.pnr || data.bookingReference}`, 'success');
        const newPnr = data.pnr || data.bookingReference || 'OK';
        setGeneratedPnr(newPnr);
        setPnr(newPnr);
        setLastName(form.apellido.toUpperCase());
        setGeneratedFlight({
          origin: form.origen,
          destination: form.destino,
          flightNumber: data.flightNumber || 'IB-RT',
          date: form.fecha,
          returnDate: form.fechaRegreso,
          departureTime: data.departureTime || '0900',
          arrivalTime: data.arrivalTime || '1100',
          bookingClass: data.bookingClass || 'Y',
        });
        await loadRecords();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error Round-Trip';
        addLog(`❌ ${msg}`, 'error');
        openModal('Error Ida y Vuelta', msg);
      } finally {
        setIsRunning(false);
      }
      return;
    }

    // FLUJO SOLO IDA (SSE)
    addLog('[SISTEMA INYECTOR V2] START - Orquestación PNR (SOLO IDA)...', 'info');
    const payload = {
      flightType: 'one-way',
      origin: form.origen,
      destination: form.destino,
      date: form.fecha,
      environment: form.environment,
      firstName: form.nombre,
      surname: form.apellido,
      email: form.mail,
      phone: form.telefono,
    };
    try {
      const response = await fetch('http://localhost:3000/api/v2/generate-pnr-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader!.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6);
            try {
              const data = JSON.parse(dataStr);
              if (data.step) {
                addLog(`[${data.step}] ➔ ${data.method} ${data.url}${data.status ? ` (${data.status})` : ''}${data.error ? ` ❌ ${data.error}` : ''}`, data.success ? 'success' : 'error');
              } else if (data.pnr) {
                const newPnr = data.pnr;
                setGeneratedPnr(newPnr);
                setPnr(newPnr);
                setLastName(form.apellido.toUpperCase());
                const mainSegment = Array.isArray(data.flightDetails) ? data.flightDetails[0] : data.flightDetails;
                setGeneratedFlight({
                  origin: mainSegment?.origin || mainSegment?.from || form.origen,
                  destination: mainSegment?.destination || mainSegment?.to || form.destino,
                  flightNumber: mainSegment?.flightNumber || mainSegment?.flight || 'IB-ONEWAY',
                  date: mainSegment?.date || form.fecha,
                  departureTime: mainSegment?.departureTime || mainSegment?.time || '0900',
                  arrivalTime: mainSegment?.arrivalTime || '1100',
                  bookingClass: mainSegment?.bookingClass || 'Y',
                });
                addLog(`🎉 PNR generado: ${newPnr}`, 'success');
                await loadRecords();
              } else if (data.message) {
                addLog(`❌ ${data.message}`, 'error');
                openModal('Error Generación V2', data.message);
              }
            } catch (e) {
              console.error('Error parseando SSE', e);
            }
          }
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error inyector V2';
      addLog(`❌ ${msg}`, 'error');
      openModal('Error Generación V2', msg);
    } finally {
      setIsRunning(false);
    }
  };

  // ==================== SELECCIÓN DE REGISTRO ====================
  const handleSelectRecord = (id: string) => {
    if (isEditing && hasUnsaved) {
      setConfirmModal({
        isOpen: true,
        title: 'Cambiar registro',
        message: 'Hay cambios sin guardar. ¿Perderlos?',
        onConfirm: () => {
          doSelectRecord(id);
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: () => {} });
        },
      });
      return;
    }
    doSelectRecord(id);
  };

  const doSelectRecord = (id: string) => {
    setSelectedRecordId(id);
    if (!id) {
      clearForm();
      return;
    }
    const record = records.find(r => r.id === id);
    if (record) {
      setPnr(record.parts[1]);
      setLastName(record.parts[2]);
      setIsAmadeus(record.parts[3] === 'YES');
      if (record.rawSegments) setSegmentsFromRecord(record.rawSegments);
    }
    setIsEditing(false);
    setHasUnsaved(false);
    setDataPrepared(false);
    setMockExecuted(false);
    setSelectedIndex(0);
  };

  const clearForm = () => {
    setPnr('');
    setLastName('');
    setIsAmadeus(false);
    setSelectedRecordId('');
    resetSegments();
    setIsEditing(false);
    setHasUnsaved(false);
    setDataPrepared(false);
    setMockExecuted(false);
    setSelectedIndex(0);
  };

  // ==================== EDICIÓN (ABM) ====================
  const handleSegmentChange = (index: number, field: keyof Segment, value: string | number | boolean) => {
    updateSegment(index, field, value);
    setHasUnsaved(true);
  };

  const handleEdit = () => {
    if (!selectedRecordId) {
      openModal('Sin registro', 'Selecciona un PNR para editar.');
      return;
    }
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setConfirmModal({
      isOpen: true,
      title: 'Cancelar edición',
      message: '¿Perder los cambios?',
      onConfirm: () => {
        setIsEditing(false);
        setHasUnsaved(false);
        if (selectedRecordId) {
          const record = records.find(r => r.id === selectedRecordId);
          if (record) {
            setPnr(record.parts[1]);
            setLastName(record.parts[2]);
            setIsAmadeus(record.parts[3] === 'YES');
            if (record.rawSegments) setSegmentsFromRecord(record.rawSegments);
          }
        } else {
          resetSegments();
        }
        setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: () => {} });
      },
    });
  };

  const handleSave = async () => {
    if (!pnr || !lastName) {
      openModal('Campos Vacíos', 'Complete PNR y apellido.');
      return;
    }
    const today = new Date(); today.setHours(0, 0, 0, 0);
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (seg.date && seg.date.length === 8) {
        const day = parseInt(seg.date.substring(0, 2));
        const month = parseInt(seg.date.substring(2, 4)) - 1;
        const year = parseInt(seg.date.substring(4, 8));
        const segDate = new Date(year, month, day);
        if (segDate < today) {
          openModal('Fecha Inválida', `Segmento ${i + 1} con fecha anterior a hoy.`);
          return;
        }
      }
      if (seg.from && seg.to && seg.from.toUpperCase() === seg.to.toUpperCase()) {
        openModal('Origen/Destino Inválido', `Segmento ${i + 1}: origen y destino iguales.`);
        return;
      }
    }
    try {
      if (selectedRecordId) {
        const statuses = segments.map(s => s.status || 'FREE');
        await updateRecord({
          recordId: selectedRecordId,
          flightType,
          pnr: pnr.toUpperCase(),
          lastName: lastName.toUpperCase(),
          isAmadeus,
          isInvoiced: segments.some(s => s.isInvoiced),
          segments,
          statuses,
          userAbm: 'OPERADOR_GENERAL',
        });
        addLog(`💾 Registro ${selectedRecordId} actualizado`, 'success');
      } else {
        await saveRecord({ pnr, lastName, flightType, isAmadeus, segments });
        addLog(`💾 PNR ${pnr} guardado`, 'success');
      }
      openModal('Éxito', 'PNR guardado correctamente.');
      setHasUnsaved(false);
      setIsEditing(false);
      await loadRecords();
    } catch (err: unknown) {
      addLog(`❌ ${ (err as Error).message }`, 'error');
      openModal('Error', (err as Error).message);
    }
  };

  const handleCopyPnr = async () => {
    if (!pnr) return;
    try {
      await navigator.clipboard.writeText(pnr);
      showToast(`✅ PNR ${pnr} copiado`);
    } catch {
      showToast('❌ No se pudo copiar');
    }
  };

  // ==================== DISRUPCIONES ====================
  const handlePrepareClick = () => {
    if (!selectedRecordId && !pnr) {
      addLog('Primero selecciona o genera un PNR.', 'error');
      return;
    }
    const seg = segments[selectedIndex];
    if (!seg) {
      addLog('Selecciona un segmento válido.', 'error');
      return;
    }
    setPrepareConfirm({ isOpen: true, segmentIndex: selectedIndex });
  };

  const doPrepare = () => {
    addLog(`📋 Preparando datos para PNR: ${pnr} (${lastName})`, 'info');
    segments.forEach((seg, idx) => {
      addLog(`Segmento ${idx + 1} (${seg.direction}): ${seg.from} → ${seg.to} ${seg.flight} ${seg.date}`, 'info');
    });
    const selected = segments[prepareConfirm.segmentIndex];
    if (selected) {
      const concatenated = `${pnr};${selected.flight};${selected.class};${selected.date};${selected.from};${selected.to};${selected.rerouting};${selected.type};${lastName}`;
      addLog(`📦 Datos armados: ${concatenated}`, 'response');
    }
    setDataPrepared(true);
    addLog('✅ Datos preparados', 'success');
    setPrepareConfirm({ isOpen: false, segmentIndex: 0 });
  };

  const handleMock = async (env: 'INT' | 'PRE') => {
    if (!pnr) return;
    addLog(`Iniciando Mock ${env}...`, 'info');
    try {
      const fn = env === 'INT' ? callMockInt : callMockPre;
      const response = await fn(pnr, lastName);
      if (response.logs && Array.isArray(response.logs)) {
        response.logs.forEach((log: Record<string, unknown>) => {
          const formatted = formatBackendLog(log, 'info');
          addLog(formatted, (log.success as boolean) ? 'success' : 'error');
        });
      }
      if (response.success) {
        addLog(`Mock ${env} exitoso`, 'success');
        setMockExecuted(true);
      } else {
        addLog(`Mock ${env} falló: ${response.message || 'Error'}`, 'error');
      }
    } catch (err: unknown) {
      addLog(`Error Mock ${env}: ${ (err as Error).message }`, 'error');
    }
  };

  const handleDisruption = async (type: 'UN' | 'UNTK' | 'FLCH') => {
    if (!pnr) return;
    const target = segments[selectedIndex];
    if (!target) return;
    if (target.type !== type) {
      addLog(`El segmento tiene tipo "${target.type}", no coincide con ${type}`, 'error');
      return;
    }
    addLog(`Inyectando disrupción ${type}...`, 'info');
    try {
      const body = {
        pnr,
        surname: lastName,
        flight: target.flight,
        flightClass: target.class,
        date: target.date,
        origin: target.from,
        destination: target.to,
        alternative: target.rerouting,
        disruptionType: type,
      };
      const response = await callDisruption(type, body);
      if (response.logs && Array.isArray(response.logs)) {
        response.logs.forEach((log: Record<string, unknown>) => {
          const formatted = formatBackendLog(log, (log.success as boolean) ? 'success' : 'error');
          addLog(formatted, (log.success as boolean) ? 'success' : 'error');
        });
      }
      if (response.success) {
        addLog(`Disrupción ${type} inyectada exitosamente`, 'success');
        await loadRecords();
      } else {
        addLog(`Disrupción ${type} falló: ${response.message || 'Error'}`, 'error');
      }
    } catch (err: unknown) {
      addLog(`Error: ${ (err as Error).message }`, 'error');
    }
  };

  // ==================== DERIVADOS ====================
  const isRoundTrip = flightType === 'round-trip' || flightType === 'connecting-round-trip';
  const isConnecting = flightType === 'connecting-one-way' || flightType === 'connecting-round-trip';
  const goSegments = segments.filter(s => s.direction === 'GO');
  const returnSegments = segments.filter(s => s.direction === 'RETURN');
  const selectedSegmentType = segments[selectedIndex]?.type || '';

  // ==================== ESTILOS ====================
  const glassContainerStyle: React.CSSProperties = {
    background: 'rgba(255, 255, 255, 0.45)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    border: '1px solid rgba(255, 255, 255, 0.4)',
    borderRadius: '16px',
    boxShadow: '0 8px 32px 0 rgba(179, 0, 0, 0.08)',
    padding: '25px 30px',
    marginBottom: '20px',
  };

  const titleGradientStyle: React.CSSProperties = {
    margin: '0 0 10px 0',
    fontSize: '2rem',
    fontWeight: '800',
    letterSpacing: '-0.5px',
    background: 'linear-gradient(135deg, #b30000 0%, #7a0000 100%)',
    backgroundClip: 'text',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    textAlign: 'center',
  };

  const buttonGroupStyle: React.CSSProperties = {
    display: 'flex',
    justifyContent: 'center',
    gap: '12px',
    marginTop: '20px',
    padding: '8px',
    background: 'rgba(255, 255, 255, 0.06)',
    backdropFilter: 'blur(12px)',
    borderRadius: '14px',
    border: '1px solid rgba(255, 255, 255, 0.15)',
    boxShadow: '0 8px 32px 0 rgba(0, 0, 0, 0.2)',
    flexWrap: 'wrap',
  };

  const getGlassButtonStyle = (disabled: boolean = false): React.CSSProperties => ({
    padding: '10px 18px',
    borderRadius: '10px',
    border: disabled ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid rgba(255, 255, 255, 0.2)',
    background: disabled ? 'rgba(0, 0, 0, 0.2)' : 'rgba(255, 255, 255, 0.1)',
    color: '#ffffff',
    fontSize: '14px',
    fontWeight: 'normal',
    cursor: disabled ? 'not-allowed' : 'pointer',
    transition: 'all 0.3s ease',
    textShadow: '1px 1px 2px rgba(0,0,0,0.4)',
    opacity: disabled ? 0.5 : 1,
    minWidth: '160px',
    textAlign: 'center',
    flex: 1,
  });

  // ==================== RENDER ====================
  return (
    <div>
      {/* 1. Selector de Tipo de Vuelo */}
      <div className="max-width-container">
        <FlightTypeSelector flightType={flightType} setFlightType={setFlightType} />
      </div>

      {/* 2. Título principal */}
      <div className="max-width-container" style={glassContainerStyle}>
        <h2 style={titleGradientStyle}>🚀 FLUJO PNRs IBERIA</h2>
        <p style={{ margin: 0, color: '#4a5568', fontSize: '1rem', fontWeight: '500', lineHeight: '1.5', textAlign: 'center' }}>
          Sincronización de peticiones en tiempo real mediante orquestador SSE ORM, Mockeo e inyecciones de Disrupciones
        </p>
      </div>

      {/* 3. VPN Status */}
      <div className="max-width-container">
        <VpnStatusBadge />
      </div>

      {/* 4. Formulario de Generación */}
      <div className="max-width-container" style={glassContainerStyle}>
        <h3 style={{ margin: '0 0 15px 0', color: '#b30000' }}>✨ Generar Nuevo PNR</h3>
        <form onSubmit={handleGenerate}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '15px', marginBottom: '15px' }}>
            <div>
              <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>Entorno</label>
              <select name="environment" value={form.environment} onChange={handleFormChange} disabled={isRunning} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ccc' }}>
                <option value="PRE">PRE (pre.iberia.com)</option>
                <option value="INT">INT (int.iberia.com)</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>Origen (IATA)</label>
              <input type="text" name="origen" value={form.origen} onChange={handleFormChange} placeholder="MAD" disabled={isRunning} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ccc', textTransform: 'uppercase' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>Destino (IATA)</label>
              <input type="text" name="destino" value={form.destino} onChange={handleFormChange} placeholder="BCN" disabled={isRunning} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ccc', textTransform: 'uppercase' }} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: isRoundTrip ? '1fr 1fr 1fr 1fr' : '1fr 1fr 1fr', gap: '15px', marginBottom: '15px' }}>
            <div>
              <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>{isRoundTrip ? 'Fecha Ida' : 'Fecha Vuelo'}</label>
              <input type="date" name="fecha" value={form.fecha} onChange={handleFormChange} disabled={isRunning} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ccc' }} />
            </div>
            {isRoundTrip && (
              <div>
                <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>Fecha Regreso</label>
                <input type="date" name="fechaRegreso" value={form.fechaRegreso} onChange={handleFormChange} disabled={isRunning} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ccc' }} />
              </div>
            )}
            <div>
              <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>Nombre</label>
              <input type="text" name="nombre" value={form.nombre} onChange={handleFormChange} disabled={isRunning} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ccc' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>Apellido</label>
              <input type="text" name="apellido" value={form.apellido} onChange={handleFormChange} disabled={isRunning} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ccc' }} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '20px' }}>
            <div>
              <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>Email</label>
              <input type="email" name="mail" value={form.mail} onChange={handleFormChange} disabled={isRunning} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ccc' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>Teléfono</label>
              <input type="text" name="telefono" value={form.telefono} onChange={handleFormChange} disabled={isRunning} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ccc' }} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
            <button type="submit" disabled={isRunning || vpnConnected !== true} style={{ background: isRunning ? '#cccccc' : '#029a0c', color: 'white', padding: '10px 20px', border: 'none', borderRadius: '4px', cursor: isRunning ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}>
              {isRunning ? '⏳ Procesando...' : '✨ Generar PNR'}
            </button>
          </div>
        </form>
        {generatedPnr && generatedFlight && (
          <div style={{ textAlign: 'center', marginTop: '15px', padding: '15px', background: '#e6f4ea', border: '1px solid #137333', borderRadius: '4px', color: '#137333', fontWeight: 'bold' }}>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '15px' }}>
              <span>🎉 PNR GENERADO: {generatedPnr}</span>
              <button onClick={handleCopyPnr} style={{ background: '#137333', color: 'white', border: 'none', borderRadius: '4px', padding: '5px 10px', cursor: 'pointer', fontSize: '0.8rem' }}>📋 Copiar</button>
            </div>
            <div>📍 {generatedFlight.origin} {isRoundTrip ? '↔' : '→'} {generatedFlight.destination}</div>
            <div>✈️ Vuelo: {generatedFlight.flightNumber}</div>
            <div>📅 Fecha Ida: {generatedFlight.date}</div>
            {generatedFlight.returnDate && <div>📅 Fecha Regreso: {generatedFlight.returnDate}</div>}
          </div>
        )}
      </div>

      {/* 5. Selector de PNR + Datos maestros + Segmentos (ABM) */}
      <div className="max-width-container" style={glassContainerStyle}>
        <h3 style={{ margin: '0 0 15px 0', color: '#b30000' }}>⚙️ Administrar PNR Existente</h3>

        <div className="segment-box" style={{ borderColor: '#0056b3', background: '#f0f7ff', marginBottom: '15px' }}>
          <RecordSelector records={records} selectedId={selectedRecordId} onSelect={handleSelectRecord} label="Seleccionar Registro:" />
        </div>

        <div className="segment-box" style={{ background: '#fff', marginBottom: '15px' }}>
          <h4 style={{ margin: 0, color: '#0056b3', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span>PNR: {pnr || '—'}</span>
            {pnr && (
              <button onClick={handleCopyPnr} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.2rem', color: '#0056b3' }} title="Copiar PNR">📋</button>
            )}
            <span>| Apellido: {lastName || '—'} | Amadeus: {isAmadeus ? 'Sí' : 'NO'}</span>
          </h4>
        </div>

        <div style={{ marginTop: '15px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <h4 style={{ margin: 0, color: '#0056b3' }}>✈️ Tramos de Ida</h4>
            {isConnecting && isEditing && (
              <button onClick={() => addSegment('GO')} style={{ padding: '6px 16px', fontSize: '13px', background: '#0056b3', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>➕ Agregar Segmento</button>
            )}
          </div>
          {goSegments.map((seg, idx) => (
            <SegmentForm
              key={idx}
              segment={seg}
              index={idx}
              displayNumber={idx + 1}
              mode={isEditing ? 'edit' : 'readonly'}
              onFieldChange={handleSegmentChange}
              statusOptions={STATUS_OPTIONS}
            />
          ))}
        </div>

        {isRoundTrip && (
          <div style={{ marginTop: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h4 style={{ margin: 0, color: '#0056b3' }}>🔙 Tramos de Vuelta</h4>
              {flightType === 'connecting-round-trip' && isEditing && (
                <button onClick={() => addSegment('RETURN')} style={{ padding: '6px 16px', fontSize: '13px', background: '#5a6268', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>➕ Agregar Segmento</button>
              )}
            </div>
            {returnSegments.map((seg, idx) => (
              <SegmentForm
                key={idx + goSegments.length}
                segment={seg}
                index={idx + goSegments.length}
                displayNumber={idx + 1}
                mode={isEditing ? 'edit' : 'readonly'}
                onFieldChange={handleSegmentChange}
                statusOptions={STATUS_OPTIONS}
              />
            ))}
          </div>
        )}

        <div style={buttonGroupStyle}>
          {!isEditing ? (
            <button onClick={handleEdit} disabled={!selectedRecordId && !pnr} style={getGlassButtonStyle(!selectedRecordId && !pnr)}>
              ✏️ EDITAR PNR
            </button>
          ) : (
            <button onClick={handleCancelEdit} style={getGlassButtonStyle(false)}>❌ Cancelar Edición</button>
          )}
          <button onClick={handleSave} disabled={!isEditing || (!selectedRecordId && !pnr)} style={getGlassButtonStyle(!isEditing || (!selectedRecordId && !pnr))}>
            💾 GUARDAR PNR
          </button>
        </div>
      </div>

      {/* 6. Disrupciones */}
      <div className="max-width-container" style={glassContainerStyle}>
        <h3 style={{ margin: '0 0 15px 0', color: '#b30000' }}>⚡ Gestión de Disrupciones</h3>

        <div style={{ marginTop: '15px', marginBottom: '15px' }}>
          <h4 style={{ color: '#fff' }}>Selecciona el segmento a disrumpir:</h4>
          {segments.map((seg, idx) => (
            <SegmentForm
              key={idx}
              segment={seg}
              index={idx}
              mode="selectable"
              isSelected={selectedIndex === idx}
              onSelect={setSelectedIndex}
            />
          ))}
        </div>

        <div style={buttonGroupStyle}>
          <button onClick={handlePrepareClick} disabled={!pnr || !vpnConnected} style={getGlassButtonStyle(!pnr || !vpnConnected)}>📂 Preparar datos</button>
          <button onClick={clearLogs} disabled={!dataPrepared} style={getGlassButtonStyle(!dataPrepared)}>🧹 Limpiar datos</button>
          <button onClick={() => handleMock('INT')} disabled={!dataPrepared || !vpnConnected} style={getGlassButtonStyle(!dataPrepared || !vpnConnected)}>🧪 Mock INT</button>
          <button onClick={() => handleMock('PRE')} disabled={!dataPrepared || !vpnConnected} style={getGlassButtonStyle(!dataPrepared || !vpnConnected)}>🧪 Mock PRE</button>
        </div>

        <div style={buttonGroupStyle}>
          <button onClick={() => handleDisruption('UN')} disabled={!mockExecuted || !vpnConnected || selectedSegmentType !== 'UN'} style={getGlassButtonStyle(!mockExecuted || !vpnConnected || selectedSegmentType !== 'UN')}>⚡ UN</button>
          <button onClick={() => handleDisruption('UNTK')} disabled={!mockExecuted || !vpnConnected || selectedSegmentType !== 'UNTK'} style={getGlassButtonStyle(!mockExecuted || !vpnConnected || selectedSegmentType !== 'UNTK')}>⚡ UNTK</button>
          <button onClick={() => handleDisruption('FLCH')} disabled={!mockExecuted || !vpnConnected || selectedSegmentType !== 'FLCH'} style={getGlassButtonStyle(!mockExecuted || !vpnConnected || selectedSegmentType !== 'FLCH')}>⚡ FLCH</button>
        </div>

        {segments.some(s => s.type && !['UN', 'UNTK', 'FLCH'].includes(s.type)) && (
          <div style={{ color: '#856404', background: '#fff3cd', padding: '8px', marginTop: '10px', textAlign: 'center' }}>
            ⚠️ Tipos diferentes a UN/UNTK/FLCH deben gestionarse manualmente.
          </div>
        )}
      </div>

      {/* 7. Terminal de Logs */}
      <div className="max-width-container">
        <ConsoleLog logs={logs} title="Terminal de Control General" height="400px" />
      </div>

      {/* Modales */}
      <ConfirmModal
        isOpen={prepareConfirm.isOpen}
        title="Confirmar preparación de datos"
        message={`Se prepararán datos para:\n${segments[prepareConfirm.segmentIndex]?.direction === 'GO' ? 'IDA' : 'VUELTA'}\nSEGMENTO ${prepareConfirm.segmentIndex + 1}\nOrigen ${segments[prepareConfirm.segmentIndex]?.from}\nDestino ${segments[prepareConfirm.segmentIndex]?.to}\n¿Confirmas?`}
        onConfirm={doPrepare}
        onCancel={() => setPrepareConfirm({ isOpen: false, segmentIndex: 0 })}
      />
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: () => {} })}
      />
      {toastMessage && <Toast message={toastMessage} />}
    </div>
  );
}
