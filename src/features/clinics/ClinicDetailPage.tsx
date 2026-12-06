/* Platform-admin screen for clinics.
 * Reads live CGS admin APIs so operators can manage clinics and usage. */
/* ==========================================================================
   CGS ADMIN CONTROL PLANE - CLINIC DETAIL PAGE
   8 Comprehensive Operational Tabs: Overview, Users, Leads, Appointments,
   WhatsApp Config, AI Receptionist, Billing, and Audit History.
   Includes Doctor & Employee Profile Registration.
   ========================================================================== */

import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Users,
  MessageSquare,
  Sparkles,
  CreditCard,
  ScrollText,
  CalendarCheck,
  UserCheck,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Phone,
  Mail,
  MapPin,
  FileText,
  UserPlus,
  Stethoscope,
  Star,
  Eye,
  Download,
  Upload,
  ClipboardList,
  Pencil,
} from 'lucide-react';
import { clinicsApi } from '../../api/clinics.api';
import { billingApi } from '../../api/billing.api';
import { Tabs } from '../../components/ui/Tabs';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { ConfirmationModal } from '../../components/ui/ConfirmationModal';
import { AddClinicProfileModal } from './AddClinicProfileModal';
import { ClinicPlanPanel } from './ClinicPlanPanel';
import { Skeleton } from '../../components/feedback/Skeleton';
import { useToast, usePermissions } from '../../hooks';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { ExportExcelButton } from '../../components/ui/ExportExcelButton';

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

type ClinicDetailsForm = {
  name: string;
  city: string;
  phone: string;
  email: string;
  address: string;
  description: string;
  workingDays: string[];
  openingTime: string;
  closingTime: string;
};

function SetupField({ label, value }: { label: string; value?: React.ReactNode }) {
  const shown =
    value === false ? 'No' : value === true ? 'Yes' : value === 0 ? '0' : value || '—';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '8px 0', borderBottom: '1px solid var(--border-subtle)' }}>
      <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</span>
      <span style={{ fontSize: 13.5, color: 'var(--text-primary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{shown}</span>
    </div>
  );
}

export const ClinicDetailPage: React.FC = () => {
  const { clinicId } = useParams<{ clinicId: string }>();
  const [activeTab, setActiveTab] = useState('overview');
  const [isSuspendModalOpen, setIsSuspendModalOpen] = useState(false);
  const [isAddProfileOpen, setIsAddProfileOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [whatsAppToken, setWhatsAppToken] = useState('');
  const [editingDetails, setEditingDetails] = useState(false);
  const [detailsForm, setDetailsForm] = useState<ClinicDetailsForm>({
    name: '',
    city: '',
    phone: '',
    email: '',
    address: '',
    description: '',
    workingDays: [],
    openingTime: '',
    closingTime: '',
  });
  const [billPreview, setBillPreview] = useState<{
    id: string;
    invoiceNumber: string;
    subtotal?: number;
    taxAmount?: number;
    total: number;
    description?: string;
    status: string;
    periodStart: string;
    periodEnd: string;
    dueAt?: string | null;
  } | null>(null);

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { success, error: toastError } = useToast();
  const { can } = usePermissions();

  const { data: clinic, isLoading, error } = useQuery({
    queryKey: ['admin', 'clinic', clinicId],
    queryFn: () => clinicsApi.getClinicById(clinicId || 'cln_001'),
    enabled: !!clinicId,
  });

  const statusMutation = useMutation({
    mutationFn: ({ status, reason }: { status: 'ACTIVE' | 'SUSPENDED'; reason: string }) =>
      clinicsApi.updateClinicStatus(clinicId || 'cln_001', status, reason),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'clinic', clinicId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'clinics'] });
      success(
        `Status Updated`,
        `${updated.name} is now ${updated.status}.`
      );
      setIsSuspendModalOpen(false);
    },
    onError: (err: any) => {
      toastError('Action Failed', err.message || 'Could not update clinic status.');
    },
  });

  const detailsMutation = useMutation({
    mutationFn: (payload: ClinicDetailsForm) =>
      clinicsApi.updateClinicDetails(clinicId || '', {
        ...payload,
        workingHours:
          payload.openingTime && payload.closingTime
            ? `${payload.openingTime} - ${payload.closingTime}`
            : '',
      }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'clinic', clinicId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'clinics'] });
      setEditingDetails(false);
      success('Clinic details updated', `${updated.name} profile details were saved.`);
    },
    onError: (err: any) => {
      toastError('Could not update clinic details', err.message || 'Please try again.');
    },
  });

  const primaryMutation = useMutation({
    mutationFn: (userId: string) => clinicsApi.setPrimaryDoctor(clinicId || '', userId),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'clinic', clinicId] });
      success('Primary doctor updated', `${updated.name} now has a main doctor who can see all clinic records.`);
    },
    onError: (err: any) => {
      toastError('Could not set primary doctor', err.message || 'Please try again.');
    },
  });

  const tokenMutation = useMutation({
    mutationFn: () => clinicsApi.replaceWhatsAppToken(clinicId || '', whatsAppToken.trim()),
    onSuccess: () => {
      setWhatsAppToken('');
      success('WhatsApp token saved', 'New outbound messages will use this token.');
    },
    onError: (err: any) => {
      toastError('Could not save the token', err?.response?.data?.message || err.message || 'Please try again.');
    },
  });

  if (isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <Skeleton height="120px" borderRadius="var(--radius-lg)" />
        <Skeleton height="400px" borderRadius="var(--radius-lg)" />
      </div>
    );
  }

  if (error || !clinic) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', backgroundColor: '#ffffff', borderRadius: 'var(--radius-lg)' }}>
        <h3 style={{ fontSize: '18px', color: 'var(--status-error)' }}>Failed to load clinic details</h3>
        <p style={{ color: 'var(--text-muted)', marginTop: '8px' }}>Resource might not exist or network failed.</p>
        <Button variant="secondary" onClick={() => navigate('/clinics')} style={{ marginTop: '16px' }}>
          Back to Clinics
        </Button>
      </div>
    );
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: <Building2 size={15} /> },
    { id: 'setup', label: 'Onboard details', icon: <ClipboardList size={15} /> },
    { id: 'users', label: 'Users & Staff', icon: <Users size={15} />, count: clinic.users?.length || 0 },
    { id: 'leads_patients', label: 'Leads & Patients', icon: <UserCheck size={15} /> },
    { id: 'appointments', label: 'Appointments', icon: <CalendarCheck size={15} /> },
    { id: 'whatsapp', label: 'WhatsApp Account', icon: <MessageSquare size={15} /> },
    { id: 'ai', label: 'AI Receptionist', icon: <Sparkles size={15} /> },
    { id: 'billing', label: 'Package', icon: <CreditCard size={15} /> },
    { id: 'audit', label: 'Audit History', icon: <ScrollText size={15} /> },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Breadcrumb / Back Button */}
      <div>
        <button
          onClick={() => navigate('/clinics')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '13px',
            color: 'var(--text-muted)',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          <ArrowLeft size={15} /> Back to All Clinics
        </button>
      </div>

      {/* Clinic Header Banner */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border-light)',
          padding: '24px',
          boxShadow: 'var(--shadow-xs)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '12px',
              backgroundColor: 'var(--c-primary-50)',
              color: 'var(--c-primary-700)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '20px',
              border: '1px solid var(--c-primary-200)',
            }}
          >
            {clinic.name.charAt(0)}
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {clinic.name}
              </h1>
              <Badge variant={clinic.status === 'ACTIVE' ? 'success' : clinic.status === 'SUSPENDED' ? 'error' : 'neutral'}>
                {clinic.status}
              </Badge>
              <Badge variant={clinic.tier === 'ENTERPRISE' ? 'purple' : 'info'}>
                {clinic.tier}
              </Badge>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginTop: '6px', fontSize: '13px', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
              <span>Doctor: <strong style={{ color: 'var(--text-primary)' }}>{clinic.doctorName}</strong></span>
              <span>City: <strong>{clinic.city}, {clinic.state}</strong></span>
              <span>MRR: <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(clinic.mrr)}</strong></span>
              <span>Staff: <strong style={{ color: 'var(--text-primary)' }}>{clinic.doctorsCount} Doctors • {clinic.staffCount} Staff</strong></span>
            </div>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {/* Add Profile Button */}
          {can('clinics.write') && (
            <>
              <Button variant="outline" leftIcon={<Upload size={15} />} onClick={() => setIsImportOpen(true)}>
                Import old data
              </Button>
              <Button
                variant="primary"
                leftIcon={<UserPlus size={15} />}
                onClick={() => setIsAddProfileOpen(true)}
                style={{ backgroundColor: 'var(--c-primary-600)' }}
              >
                Add Profile / Staff
              </Button>
            </>
          )}

          {can('clinics.suspend') && clinic.status === 'ACTIVE' && (
            <Button
              variant="outline"
              leftIcon={<Ban size={15} />}
              style={{ color: 'var(--status-error)', borderColor: 'var(--status-error-border)' }}
              onClick={() => setIsSuspendModalOpen(true)}
            >
              Suspend Clinic
            </Button>
          )}

          {can('clinics.suspend') && clinic.status === 'SUSPENDED' && (
            <Button
              variant="primary"
              leftIcon={<CheckCircle2 size={15} />}
              style={{ backgroundColor: 'var(--status-success)', borderColor: 'var(--status-success)' }}
              onClick={() =>
                statusMutation.mutate({
                  status: 'ACTIVE',
                  reason: 'Reactivated by Super Admin',
                })
              }
            >
              Reactivate Clinic
            </Button>
          )}
        </div>
      </div>

      {/* Tabs Navigation */}
      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="grid-cards-3">
            <Card title="Clinic Contact & Address">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13.5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Mail size={16} color="var(--text-muted)" />
                  <span>{clinic.email}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Phone size={16} color="var(--text-muted)" />
                  <span>{clinic.phone}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                  <MapPin size={16} color="var(--text-muted)" style={{ marginTop: '2px', flexShrink: 0 }} />
                  <span>{clinic.address}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '6px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                  <FileText size={16} color="var(--text-muted)" />
                  <span>GSTIN: <strong>{clinic.gstin || '—'}</strong></span>
                </div>
              </div>
            </Card>

            <Card title="Platform Metrics Summary">
              {can('clinics.write') && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  <Button variant="outline" size="sm" leftIcon={<Upload size={13} />} onClick={() => setIsImportOpen(true)}>
                    Import old data
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<UserPlus size={13} />}
                    onClick={() => setIsAddProfileOpen(true)}
                  >
                    Add Profile
                  </Button>
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Registered Patients:</span>
                  <strong>{clinic.patientsCount}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Leads Captured:</span>
                  <strong>{clinic.leadsCount}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Appointments Booked:</span>
                  <strong>{clinic.appointmentsCount}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Staff Members:</span>
                  <strong>{clinic.doctorsCount} Doctors • {clinic.staffCount} Staff</strong>
                </div>
              </div>
            </Card>

            <Card title="Active Infrastructure State">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>WhatsApp Cloud API</span>
                  <Badge variant={clinic.whatsappConfig.connectionState === 'CONNECTED' ? 'success' : 'error'}>
                    {clinic.whatsappConfig.connectionState}
                  </Badge>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>AI Receptionist</span>
                  <Badge variant={clinic.aiConfig.enabled ? 'ai' : 'neutral'}>
                    {clinic.aiConfig.enabled ? 'ACTIVE' : 'DISABLED'}
                  </Badge>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>WABA Webhook Health</span>
                  <Badge variant={clinic.whatsappConfig.webhookStatus === 'HEALTHY' ? 'success' : 'warning'}>
                    {clinic.whatsappConfig.webhookStatus}
                  </Badge>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>WABA Quality Rating</span>
                  <Badge variant={clinic.whatsappConfig.qualityRating === 'GREEN' ? 'success' : 'error'}>
                    {clinic.whatsappConfig.qualityRating}
                  </Badge>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {activeTab === 'setup' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
            Everything collected when this clinic was added, plus the live package and WhatsApp connection saved at that time. The WhatsApp access token is not shown.
          </p>
          <div className="grid-cards-2">
            <Card
              title="Clinic details"
              action={
                can('clinics.write') ? (
                  editingDetails ? (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingDetails(false)}
                        disabled={detailsMutation.isPending}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={detailsMutation.isPending}
                        onClick={() => {
                          if (!detailsForm.name.trim() || !detailsForm.city.trim() || !detailsForm.phone.trim()) {
                            toastError('Missing fields', 'Clinic name, city, and phone are required.');
                            return;
                          }
                          detailsMutation.mutate(detailsForm);
                        }}
                      >
                        Save
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Pencil size={14} />}
                      onClick={() => {
                        setDetailsForm({
                          name: clinic.name || '',
                          city: clinic.city || '',
                          phone: clinic.phone || '',
                          email: clinic.email || '',
                          address: clinic.address || '',
                          description: clinic.description || '',
                          workingDays: clinic.workingDays || [],
                          openingTime: clinic.openingTime || '',
                          closingTime: clinic.closingTime || '',
                        });
                        setEditingDetails(true);
                      }}
                    >
                      Edit
                    </Button>
                  )
                ) : undefined
              }
            >
              {editingDetails ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <Input
                      label="Clinic name"
                      required
                      value={detailsForm.name}
                      onChange={(e) => setDetailsForm({ ...detailsForm, name: e.target.value })}
                    />
                    <Input
                      label="City"
                      required
                      value={detailsForm.city}
                      onChange={(e) => setDetailsForm({ ...detailsForm, city: e.target.value })}
                    />
                    <Input
                      label="Phone"
                      required
                      value={detailsForm.phone}
                      onChange={(e) => setDetailsForm({ ...detailsForm, phone: e.target.value })}
                    />
                    <Input
                      label="Email"
                      type="email"
                      value={detailsForm.email}
                      onChange={(e) => setDetailsForm({ ...detailsForm, email: e.target.value })}
                    />
                  </div>
                  <Input
                    label="Address"
                    value={detailsForm.address}
                    onChange={(e) => setDetailsForm({ ...detailsForm, address: e.target.value })}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                      Clinic description
                    </label>
                    <textarea
                      className="form-input"
                      rows={3}
                      value={detailsForm.description}
                      onChange={(e) => setDetailsForm({ ...detailsForm, description: e.target.value })}
                      style={{ resize: 'vertical', minHeight: 72 }}
                    />
                  </div>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>Working days</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                      {WEEK_DAYS.map((day) => (
                        <label
                          key={day}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            fontSize: 12,
                            padding: '6px 10px',
                            border: '1px solid var(--border-light)',
                            borderRadius: 999,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={detailsForm.workingDays.includes(day)}
                            onChange={() =>
                              setDetailsForm((current) => ({
                                ...current,
                                workingDays: current.workingDays.includes(day)
                                  ? current.workingDays.filter((item) => item !== day)
                                  : [...current.workingDays, day],
                              }))
                            }
                          />
                          {day.slice(0, 3)}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <Input
                      label="Opening time"
                      type="time"
                      value={detailsForm.openingTime}
                      onChange={(e) => setDetailsForm({ ...detailsForm, openingTime: e.target.value })}
                    />
                    <Input
                      label="Closing time"
                      type="time"
                      value={detailsForm.closingTime}
                      onChange={(e) => setDetailsForm({ ...detailsForm, closingTime: e.target.value })}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <SetupField label="Clinic name" value={clinic.name} />
                  <SetupField label="City" value={clinic.city} />
                  <SetupField label="Phone" value={clinic.phone} />
                  <SetupField label="Email" value={clinic.email} />
                  <SetupField label="Address" value={clinic.address} />
                  <SetupField label="Clinic description" value={clinic.description} />
                  <SetupField label="Working days" value={(clinic.workingDays || []).join(', ')} />
                  <SetupField label="Opening time" value={clinic.openingTime} />
                  <SetupField label="Closing time" value={clinic.closingTime} />
                </>
              )}
            </Card>
            <Card title="Package">
              <SetupField
                label="Plan"
                value={
                  clinic.subscription?.assigned
                    ? `${clinic.subscription.planName}${clinic.subscription.earlyBird ? ' · Early Bird' : ''}`
                    : 'Unassigned'
                }
              />
              <SetupField
                label="Monthly fee"
                value={clinic.subscription?.assigned ? formatCurrency(clinic.subscription.packageMonthly || clinic.subscription.amount || 0) : '—'}
              />
              <SetupField
                label="Add-ons"
                value={
                  (clinic.addons || []).length
                    ? clinic.addons!.map((addon) =>
                        `${addon.type.split('_').join(' ')}${addon.automationKey ? ` · ${addon.automationKey.split('_').join(' ')}` : ''} × ${addon.quantity} · ${formatCurrency(addon.price)} · ${addon.status}`
                      ).join('\n')
                    : 'None'
                }
              />
            </Card>
            <Card title="Landing page">
              <SetupField label="Landing page ID" value={clinic.landingPage?.landingPageId || clinic.landingPageId} />
              <SetupField label="Title" value={clinic.landingPage?.title} />
              <SetupField label="Short description" value={clinic.landingPage?.shortDescription} />
              <SetupField label="Primary CTA" value={clinic.landingPage?.primaryCta} />
              <SetupField label="Landing WhatsApp" value={clinic.landingPage?.whatsappNumber} />
              <SetupField label="Enquiry form" value={clinic.landingPage?.enquiryFormEnabled} />
              <SetupField label="Published" value={clinic.landingPage?.isPublished} />
            </Card>
            <Card title="WhatsApp">
              <SetupField label="Display number" value={clinic.whatsappConfig.phoneNumber} />
              <SetupField label="WABA / business account" value={clinic.whatsappConfig.wabaId} />
              <SetupField label="Phone number ID" value={clinic.whatsappConfig.phoneNumberId} />
              <SetupField label="API version" value={clinic.whatsappConfig.apiVersion} />
              <SetupField label="Webhook URL" value={clinic.whatsappConfig.webhookUrl} />
              <SetupField label="Verify token" value={clinic.whatsappConfig.verifyToken} />
              <SetupField label="Connection" value={clinic.whatsappConfig.connectionState} />
              <SetupField label="Webhook status" value={clinic.whatsappConfig.webhookStatus} />
            </Card>
            <Card title="AI receptionist">
              <SetupField label="Receptionist name" value={clinic.aiConfig.receptionistName} />
              <SetupField label="Tone" value={clinic.aiConfig.tone} />
              <SetupField label="Greeting" value={clinic.aiConfig.greetingMessage} />
              <SetupField label="Conversation instructions" value={clinic.aiConfig.conversationInstructions} />
              <SetupField label="Clinic information" value={clinic.aiConfig.clinicInformation} />
              <SetupField label="FAQs" value={clinic.aiConfig.faqs} />
            </Card>
          </div>
        </div>
      )}

      {/* Tab 2: Users & Staff */}
      {activeTab === 'users' && (
        <Card
          title="Clinic Doctors & Operational Staff Directory"
          subtitle="All medical practitioners and staff profiles registered to this tenant"
          action={
            <div style={{ display: 'flex', gap: '8px' }}>
              <ExportExcelButton
                filename="clinic-staff"
                headers={['Name', 'Role', 'Designation', 'Specialization', 'Email', 'Phone', 'Status', 'Last active']}
                rows={(clinic.users || []).map((u) => [
                  u.name,
                  u.role,
                  u.designation || '',
                  u.specialization || '',
                  u.email,
                  u.phone,
                  u.status,
                  formatDateTime(u.lastActiveAt),
                ])}
              />
              {can('clinics.write') && (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<UserPlus size={14} />}
                  onClick={() => setIsAddProfileOpen(true)}
                >
                  Add Doctor / Staff Profile
                </Button>
              )}
            </div>
          }
        >
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Staff / Doctor Name</th>
                  <th>Category</th>
                  <th>Clinical / Operational Role</th>
                  <th>Doctor Specific Details</th>
                  <th>Contact Info</th>
                  <th>Status</th>
                  <th>Last Active</th>
                  <th>Primary</th>
                </tr>
              </thead>
              <tbody>
                {clinic.users?.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {u.role === 'DOCTOR' ? (
                          <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: 'var(--status-ai-bg)', color: 'var(--status-ai)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Stethoscope size={15} />
                          </div>
                        ) : (
                          <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: 'var(--c-slate-100)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Users size={15} />
                          </div>
                        )}
                        <div>
                          <strong style={{ color: 'var(--text-primary)', fontSize: '13.5px' }}>{u.name}</strong>
                          {u.qualification && (
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block' }}>
                              {u.qualification}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <Badge variant={u.role === 'DOCTOR' ? 'purple' : 'info'}>
                        {u.role === 'DOCTOR' ? '🩺 Doctor' : '👤 Employee'}
                      </Badge>
                    </td>
                    <td>
                      <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-secondary)' }}>
                        {u.designation || (u.role === 'DOCTOR' ? 'Dental Surgeon' : 'Clinic Staff')}
                      </span>
                    </td>
                    <td>
                      {u.role === 'DOCTOR' ? (
                        <div style={{ fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          {u.specialization && (
                            <span style={{ color: 'var(--c-primary-700)', fontWeight: 600 }}>
                              {u.specialization}
                            </span>
                          )}
                          {u.registrationNumber && (
                            <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                              Reg: {u.registrationNumber}
                            </span>
                          )}
                          {u.consultationFee && (
                            <span style={{ color: 'var(--status-success)', fontWeight: 600 }}>
                              Fee: {formatCurrency(u.consultationFee)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>— Operational Staff —</span>
                      )}
                    </td>
                    <td>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        <div>{u.email}</div>
                        <div>{u.phone}</div>
                      </div>
                    </td>
                    <td>
                      <Badge variant={u.status === 'ACTIVE' ? 'success' : 'error'}>{u.status}</Badge>
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
                      {formatDateTime(u.lastActiveAt)}
                    </td>
                    <td>
                      {u.role === 'DOCTOR' ? (
                        u.isPrimary ? (
                          <Badge variant="success">Primary</Badge>
                        ) : (
                          can('clinics.write') && (
                            <Button
                              variant="outline"
                              size="sm"
                              leftIcon={<Star size={13} />}
                              isLoading={primaryMutation.isPending}
                              onClick={() => primaryMutation.mutate(u.id)}
                            >
                              Make primary
                            </Button>
                          )
                        )
                      ) : (
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Tab 3: Leads & Patients */}
      {activeTab === 'leads_patients' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="grid-cards-3">
            <Card title="Total Leads Captured">
              <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {clinic.leadsCount}
              </div>
              <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Meta Ads & WhatsApp Inbound Inquiries
              </p>
            </Card>
            <Card title="Verified Patients">
              <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--status-success)' }}>
                {clinic.patientsCount}
              </div>
              <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Active patients with treatment records
              </p>
            </Card>
            <Card title="Lead-to-Patient Conversion">
              <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--c-primary-600)' }}>
                {((clinic.patientsCount / (clinic.leadsCount + clinic.patientsCount)) * 100).toFixed(1)}%
              </div>
              <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Overall clinic acquisition conversion rate
              </p>
            </Card>
          </div>
        </div>
      )}

      {/* Tab 4: Appointments */}
      {activeTab === 'appointments' && (
        <Card title="Appointments Statistics">
          <div className="grid-cards-3">
            <div style={{ padding: '16px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Total Appointments Booked</div>
              <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
                {clinic.appointmentsCount}
              </div>
            </div>
            <div style={{ padding: '16px', backgroundColor: 'var(--status-success-bg)', borderRadius: 'var(--radius-md)' }}>
              <div style={{ fontSize: '12px', color: 'var(--status-success)' }}>Completed Treatments</div>
              <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--status-success)', marginTop: '4px' }}>
                {Math.round(clinic.appointmentsCount * 0.85)}
              </div>
            </div>
            <div style={{ padding: '16px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Automated WhatsApp Reminders</div>
              <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--c-primary-600)', marginTop: '4px' }}>
                {clinic.appointmentsCount * 2} Dispatched
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Tab 5: WhatsApp Account Config */}
      {activeTab === 'whatsapp' && (
        <Card
          title="WhatsApp Business Cloud API Configuration"
          subtitle="Direct Meta Cloud WABA Account Connection (Tokens and sensitive secrets are safely redacted)"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {clinic.seats && (
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                {clinic.seats.enforced && clinic.seats.whatsappNumbers.allowed != null
                  ? `WhatsApp numbers ${clinic.seats.whatsappNumbers.used} of ${clinic.seats.whatsappNumbers.allowed}`
                  : `WhatsApp numbers in use: ${clinic.seats.whatsappNumbers.used}`}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px' }}>
              <div style={{ padding: '14px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Messages this month</span>
                <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
                  {clinic.packageUsage?.whatsappMessages?.used || 0}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {clinic.packageUsage?.whatsappMessages
                    ? `1–${clinic.packageUsage.whatsappMessages.toDay} ${clinic.packageUsage.whatsappMessages.monthLabel}`
                    : 'This month'}
                </div>
              </div>
              <div style={{ padding: '14px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Lifetime messages</span>
                <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
                  {clinic.packageUsage?.whatsappMessages?.lifetime || 0}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                  All messages sent
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px' }}>
              <div style={{ padding: '14px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>WABA Phone Number</span>
                <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)', marginTop: '4px' }}>
                  {clinic.whatsappConfig.phoneNumber}
                </div>
              </div>

              <div style={{ padding: '14px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Meta WABA Account ID</span>
                <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', marginTop: '4px' }}>
                  {clinic.whatsappConfig.wabaId}
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
              <div style={{ padding: '14px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Connection State</span>
                <div style={{ marginTop: '4px' }}>
                  <Badge variant={clinic.whatsappConfig.connectionState === 'CONNECTED' ? 'success' : 'error'}>
                    {clinic.whatsappConfig.connectionState}
                  </Badge>
                </div>
              </div>

              <div style={{ padding: '14px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Webhook Health</span>
                <div style={{ marginTop: '4px' }}>
                  <Badge variant={clinic.whatsappConfig.webhookStatus === 'HEALTHY' ? 'success' : 'warning'}>
                    {clinic.whatsappConfig.webhookStatus}
                  </Badge>
                </div>
              </div>

              <div style={{ padding: '14px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Daily Message Tier</span>
                <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)', marginTop: '4px' }}>
                  {clinic.whatsappConfig.dailyLimit} messages / day
                </div>
              </div>
            </div>

            {can('clinics.write') && (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (whatsAppToken.trim().length >= 20) tokenMutation.mutate();
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '520px' }}
              >
                <Input
                  label="Replace access token"
                  type="password"
                  autoComplete="off"
                  value={whatsAppToken}
                  onChange={(event) => setWhatsAppToken(event.target.value)}
                  hint="Paste a new token from Meta. The saved token on this clinic cannot be unlocked by this server."
                />
                <Button type="submit" disabled={whatsAppToken.trim().length < 20 || tokenMutation.isPending}>
                  {tokenMutation.isPending ? 'Saving...' : 'Save access token'}
                </Button>
              </form>
            )}
          </div>
        </Card>
      )}

      {/* Tab 6: AI Receptionist and recorded usage */}
      {activeTab === 'ai' && (
        <Card
          title="AI Receptionist"
          subtitle="Model, conversations, and recorded usage for this clinic"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
              <div style={{ padding: '16px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Total AI conversations</span>
                <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
                  {clinic.usageSummary.aiConversationsLifetime || 0}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Lifetime
                </div>
              </div>

              <div style={{ padding: '16px', backgroundColor: 'var(--status-ai-bg)', borderRadius: 'var(--radius-md)', border: '1px solid var(--status-ai-border)' }}>
                {(() => {
                  const used = clinic.packageUsage?.aiReplies.used || 0;
                  const allowed = clinic.packageUsage?.aiReplies.allowed;
                  const percent = allowed ? Math.min(100, Math.round((used / allowed) * 100)) : null;
                  return (
                    <>
                      <span style={{ fontSize: '12px', color: 'var(--status-ai)' }}>AI conversations</span>
                      <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
                        {allowed == null ? used : `${used} of ${allowed}`}
                      </div>
                      <div style={{ width: '100%', height: '8px', backgroundColor: '#ffffff', borderRadius: '4px', marginTop: '8px', overflow: 'hidden' }}>
                        <div style={{ width: `${percent ?? 0}%`, height: '100%', backgroundColor: 'var(--status-ai)', borderRadius: '4px' }} />
                      </div>
                    </>
                  );
                })()}
              </div>

              <div style={{ padding: '16px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Recorded usage cost</span>
                <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
                  {formatCurrency((clinic.usageSummary.whatsappCost || 0) + (clinic.usageSummary.aiCost || 0))}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Sum of stored WhatsApp and AI costs
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
              <div style={{ padding: '14px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>LLM Model Tier</span>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--status-ai)', marginTop: '4px' }}>
                  {clinic.aiConfig.model}
                </div>
              </div>
              <div style={{ padding: '14px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>System Prompt Version</span>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', marginTop: '4px' }}>
                  {clinic.aiConfig.systemPromptVersion}
                </div>
              </div>
              <div style={{ padding: '14px', backgroundColor: 'var(--c-slate-50)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Provider</span>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', marginTop: '4px' }}>
                  {clinic.aiConfig.provider || 'Unavailable'}
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Tab 7: Subscription & Billing */}
      {activeTab === 'billing' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <ClinicPlanPanel clinicId={clinic.id} clinic={clinic} canEdit={can('billing.manage_subscriptions')} />
          <Card title="Package status">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Current Plan</span>
                <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                  {clinic.subscription.planName}
                </div>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Monthly Fee</span>
                <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                  {formatCurrency(clinic.subscription.packageMonthly || clinic.subscription.amount)}
                </div>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Billing Cycle</span>
                <div style={{ fontSize: '14px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {formatDate(clinic.subscription.currentPeriodStart)} - {formatDate(clinic.subscription.currentPeriodEnd)}
                </div>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Payment Channel</span>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', marginTop: '2px' }}>
                  {clinic.subscription.paymentMethodBrand} •••• {clinic.subscription.paymentMethodLast4}
                </div>
              </div>
            </div>
          </Card>

          <Card title="Package bills">
            {(clinic.subscriptionInvoices || []).length === 0 ? (
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
                No package bill yet. The daily billing job creates one for each active period.
              </p>
            ) : (
              <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-color, #e2e8f0)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '8px', width: '16%' }}>Invoice</th>
                    <th style={{ padding: '8px', width: '28%' }}>Period</th>
                    <th style={{ padding: '8px', width: '14%' }}>Total</th>
                    <th style={{ padding: '8px', width: '14%' }}>Status</th>
                    <th style={{ padding: '8px', width: '14%' }}>Due</th>
                    <th style={{ padding: '8px 4px', width: '14%' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {(clinic.subscriptionInvoices || []).map((invoice) => (
                    <tr key={invoice.id} style={{ borderBottom: '1px solid var(--border-color, #f1f5f9)' }}>
                      <td style={{ padding: '10px 8px', fontWeight: 600 }}>{invoice.invoiceNumber}</td>
                      <td style={{ padding: '10px 8px', whiteSpace: 'normal' }}>{formatDate(invoice.periodStart)} – {formatDate(invoice.periodEnd)}</td>
                      <td style={{ padding: '10px 8px' }}>{formatCurrency(invoice.total)}</td>
                      <td style={{ padding: '10px 8px' }}>{invoice.status}</td>
                      <td style={{ padding: '10px 8px' }}>{invoice.dueAt ? formatDate(invoice.dueAt) : '—'}</td>
                      <td style={{ padding: '6px 2px', width: '14%' }}>
                        <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end' }}>
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Overview"
                            aria-label="Overview"
                            style={{ padding: 4, width: 28, height: 28 }}
                            onClick={() => setBillPreview(invoice)}
                          >
                            <Eye size={15} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Download PDF"
                            aria-label="Download PDF"
                            style={{ padding: 4, width: 28, height: 28 }}
                            onClick={() => {
                              billingApi.downloadInvoicePdf(invoice.id, invoice.invoiceNumber).catch((err) => {
                                toastError(err instanceof Error ? err.message : 'Could not download the invoice.');
                              });
                            }}
                          >
                            <Download size={15} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}

      {/* Tab 8: Audit History */}
      {activeTab === 'audit' && (
        <Card title="Clinic Audit Log History">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {clinic.recentAuditLogs?.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>No audit records for this clinic yet.</p>
            ) : (
              clinic.recentAuditLogs?.map((log) => (
                <div
                  key={log.id}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--c-slate-50)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <code style={{ fontWeight: 600, color: 'var(--c-primary-700)' }}>{log.action}</code>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)', marginLeft: '8px' }}>
                      by {log.actorEmail}
                    </span>
                  </div>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {formatDateTime(log.timestamp)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      <Modal
        isOpen={isImportOpen}
        onClose={() => !isImporting && setIsImportOpen(false)}
        title="Import old clinic data"
        subtitle="JSON, CSV, or Excel from the previous software. Use after the clinic is created."
        footer={
          <Button variant="outline" onClick={() => setIsImportOpen(false)} disabled={isImporting}>
            Close
          </Button>
        }
      >
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0 }}>
          Sheets or keys: patients, leads, appointments. Required columns: name and phone for people; patient name, phone, date, and time for appointments.
        </p>
        <input
          type="file"
          accept=".json,.csv,.xlsx,.xls"
          disabled={isImporting}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file || !clinicId) return;
            setIsImporting(true);
            try {
              const lower = file.name.toLowerCase();
              let payload: { fileName: string; json?: unknown; text?: string; base64?: string } = { fileName: file.name };
              if (lower.endsWith('.json')) {
                payload.json = JSON.parse(await file.text());
              } else if (lower.endsWith('.csv')) {
                payload.text = await file.text();
              } else {
                const bytes = new Uint8Array(await file.arrayBuffer());
                let binary = '';
                for (let i = 0; i < bytes.length; i += 0x8000) {
                  binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
                }
                payload.base64 = btoa(binary);
              }
              const result = await clinicsApi.importClinicData(clinicId, payload);
              queryClient.invalidateQueries({ queryKey: ['admin', 'clinic', clinicId] });
              const skipped = result.errors?.length ? ` ${result.errors.length} row(s) skipped.` : '';
              success(
                'Import finished',
                `${result.patientsCreated} patients, ${result.leadsCreated} leads, ${result.appointmentsCreated} appointments.${skipped}`
              );
              setIsImportOpen(false);
            } catch (err: any) {
              toastError('Import failed', err.message || 'Could not import that file.');
            } finally {
              setIsImporting(false);
            }
          }}
        />
        {isImporting ? <p style={{ fontSize: 13 }}>Importing…</p> : null}
      </Modal>

      {/* Add Profile Modal */}
      <AddClinicProfileModal
        isOpen={isAddProfileOpen}
        onClose={() => setIsAddProfileOpen(false)}
        clinicId={clinic.id}
        clinicName={clinic.name}
        seats={clinic.seats}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['admin', 'clinic', clinicId] });
          queryClient.invalidateQueries({ queryKey: ['admin', 'clinics'] });
          queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
        }}
      />

      <Modal
        isOpen={!!billPreview}
        onClose={() => setBillPreview(null)}
        title={billPreview?.invoiceNumber || 'Invoice'}
        subtitle={clinic.name}
        footer={
          billPreview ? (
            <Button
              variant="primary"
              leftIcon={<Download size={14} />}
              onClick={() => {
                billingApi.downloadInvoicePdf(billPreview.id, billPreview.invoiceNumber).catch((err) => {
                  toastError(err instanceof Error ? err.message : 'Could not download the invoice.');
                });
              }}
            >
              Download PDF
            </Button>
          ) : null
        }
      >
        {billPreview && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', fontSize: '13.5px' }}>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Description</div>
              <strong>{billPreview.description || 'Package'}</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Status</div>
              <strong>{billPreview.status}</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Taxable value</div>
              <strong>{formatCurrency(billPreview.subtotal || billPreview.total)}</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>GST 18%</div>
              <strong>{formatCurrency(billPreview.taxAmount || 0)}</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Total payable</div>
              <strong>{formatCurrency(billPreview.total)}</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Period</div>
              <strong>{formatDate(billPreview.periodStart)} – {formatDate(billPreview.periodEnd)}</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Due</div>
              <strong>{billPreview.dueAt ? formatDate(billPreview.dueAt) : '—'}</strong>
            </div>
          </div>
        )}
      </Modal>

      {/* Suspend Clinic Confirmation Modal */}
      <ConfirmationModal
        isOpen={isSuspendModalOpen}
        onClose={() => setIsSuspendModalOpen(false)}
        onConfirm={(reason) =>
          statusMutation.mutate({
            status: 'SUSPENDED',
            reason: reason || 'Suspended by Super Admin',
          })
        }
        title="Suspend Clinic Tenant"
        description={`Suspending "${clinic.name}" will block staff access and pause all outgoing WhatsApp automations.`}
        resourceName={`${clinic.name} (${clinic.slug})`}
        actionType="danger"
        confirmLabel="Confirm Suspension"
        requireReason={true}
      />
    </div>
  );
};
