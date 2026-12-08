import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAdmin } from '../context/AdminContext';
import { getInscricoes, deleteInscricao } from '../services/firestore';
import { sendConfirmationEmail } from '../services/emailService';
import { exportToXLSX, formatCPFDisplay, parseDateBR, calcAge, matchesInscritoSearch } from '../utils';
import { Search, Download, Trash2, LayoutDashboard, Mail, X } from 'lucide-react';
import toast from 'react-hot-toast';

const SEARCH_FIELDS = [
  { value: 'all', label: 'Todos os campos', placeholder: 'Buscar por nome, e-mail, telefone ou CPF...' },
  { value: 'nome', label: 'Nome / Sobrenome', placeholder: 'Buscar por nome ou sobrenome...' },
  { value: 'email', label: 'E-mail', placeholder: 'Buscar por e-mail...' },
  { value: 'telefone', label: 'Telefone', placeholder: 'Buscar por telefone (com ou sem DDD)...' },
  { value: 'cpf', label: 'CPF', placeholder: 'Buscar por CPF (com ou sem pontuação)...' },
];

export default function AdminInscritos() {
  const { isAdmin } = useAdmin();
  const navigate = useNavigate();
  const [registros, setRegistros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [searchField, setSearchField] = useState('all');
  const [deleting, setDeleting] = useState(null);
  const [sendingEmailId, setSendingEmailId] = useState(null);

  useEffect(() => {
    if (!isAdmin) { navigate('/admin'); return; }

    async function loadData() {
      setLoading(true);
      const data = await getInscricoes();
      setRegistros(data);
      setLoading(false);
    }

    loadData();
  }, [isAdmin, navigate]);


  const activeSearchMeta = SEARCH_FIELDS.find(f => f.value === searchField) || SEARCH_FIELDS[0];

  const filtered = useMemo(() => {
    if (!search.trim()) return registros;
    return registros.filter(r => matchesInscritoSearch(r, search, searchField));
  }, [registros, search, searchField]);

  async function handleDelete(id, nome) {
    if (!confirm(`Tem certeza que deseja excluir a inscrição de "${nome}"?`)) return;
    setDeleting(id);
    try {
      await deleteInscricao(id);
      setRegistros(prev => prev.filter(r => r.id !== id));
      toast.success('Inscrição excluída com sucesso.');
    } catch {
      toast.error('Erro ao excluir inscrição.');
    }
    setDeleting(null);
  }

  async function handleSendEmail(registro) {
    setSendingEmailId(registro.id);
    const toastId = toast.loading(`Enviando e-mail para ${registro.email}...`);
    try {
      const res = await sendConfirmationEmail(registro);
      if (res.success) {
        toast.success(`E-mail de confirmação enviado para ${registro.email}! 📬`, { id: toastId });
      } else {
        toast.error(`Não foi possível enviar: ${res.message || 'Verifique as credenciais de envio de e-mail no servidor.'}`, { id: toastId });
      }
    } catch {
      toast.error('Erro inesperado ao enviar e-mail.', { id: toastId });
    } finally {
      setSendingEmailId(null);
    }
  }

  const formatDate = (ts) => {
    if (!ts) return '-';
    const d = ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts);
    return d.toLocaleString('pt-BR');
  };

  if (!isAdmin) return null;

  return (
    <div className="admin-page">
      <div className="admin-container wide">
        {/* Header */}
        <div className="list-header">
          <div>
            <h2>Lista de Inscritos</h2>
            <p className="list-subtitle">
              {loading ? 'Carregando...' : `${filtered.length} de ${registros.length} inscrição(ões)`}
            </p>
          </div>
          <div className="list-actions">
            <div className="search-group">
              <select
                className="search-field-select"
                value={searchField}
                onChange={(e) => setSearchField(e.target.value)}
                aria-label="Filtrar busca por campo"
              >
                {SEARCH_FIELDS.map(f => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </select>
              <div className="search-wrapper">
                <Search size={16} className="search-icon" />
                <input
                  className="search-input"
                  placeholder={activeSearchMeta.placeholder}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => setSearch('')}
                    title="Limpar busca"
                    aria-label="Limpar busca"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>
            <button
              className="btn-action btn-info"
              onClick={() => exportToXLSX(registros)}
              disabled={registros.length === 0}
            >
              <Download size={16} /> Exportar Excel
            </button>
            <Link to="/admin/painel" className="btn-action btn-secondary">
              <LayoutDashboard size={16} /> Painel
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="page-center"><div className="spinner" /></div>
        ) : registros.length === 0 ? (
          <div className="empty-state">
            <p>Nenhuma inscrição encontrada.</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <p>Nenhum inscrito encontrado para &ldquo;{search}&rdquo;.</p>
            <button
              type="button"
              className="btn-action btn-secondary"
              style={{ marginTop: '12px' }}
              onClick={() => setSearch('')}
            >
              Limpar busca
            </button>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>CPF</th>
                  <th>Nome</th>
                  <th>E-mail</th>
                  <th>Telefone</th>
                  <th>Estado Civil</th>
                  <th>Data Nasc.</th>
                  <th>Idade</th>
                  <th>Chefe</th>
                  <th>Criado em</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, idx) => (
                  <tr key={r.id}>
                    <td>{idx + 1}</td>
                    <td className="mono">{formatCPFDisplay(r.cpf)}</td>
                    <td>{r.nome}</td>
                    <td>{r.email}</td>
                    <td className="mono">{r.telefone || '-'}</td>
                    <td>
                      <div>{r.estado_civil || '-'}</div>
                      {r.conjuge_nome && (
                        <div style={{ fontSize: '11px', color: '#a5b4fc', marginTop: '3px' }}>
                          💍 {r.conjuge_nome}
                        </div>
                      )}
                    </td>
                    <td>{r.data_nascimento || '-'}</td>
                    <td>{r.idade ?? (r.data_nascimento ? calcAge(parseDateBR(r.data_nascimento)) : null) ?? '-'}</td>
                    <td>
                      {r.estado_civil?.toLowerCase().includes('menor') ? (
                        <span className="badge badge-neutral" title="Menor de idade não pode ser chefe">
                          Menor
                        </span>
                      ) : (
                        <span className={`badge ${r.chefe_de_equipe ? 'badge-open' : 'badge-neutral'}`}>
                          {r.chefe_de_equipe ? 'Sim' : 'Não'}
                        </span>
                      )}
                    </td>
                    <td>{formatDate(r.created_at)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          className="btn-resend-email"
                          onClick={() => handleSendEmail(r)}
                          disabled={sendingEmailId === r.id}
                          title="Reenviar e-mail de confirmação"
                        >
                          <Mail size={14} /> {sendingEmailId === r.id ? '...' : 'Enviar E-mail'}
                        </button>
                        <button
                          className="btn-delete"
                          onClick={() => handleDelete(r.id, r.nome)}
                          disabled={deleting === r.id}
                          title="Excluir inscrição"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

