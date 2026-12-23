import React, { useState } from 'react';
import { Check, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import type { TaxProfileRecord } from '../lib/apiClient.ts';

interface ProfileSwitcherProps {
  isAuthenticated: boolean;
  profiles: TaxProfileRecord[];
  activeProfileId: string | null;
  currentProfileName: string;
  onSwitchProfile: (profileId: string) => void;
  onCreateProfile: (name: string) => Promise<void>;
  onRenameProfile: (profileId: string, name: string) => Promise<void>;
  onDeleteProfile: (profileId: string) => Promise<void>;
  onOpenAuth: () => void;
}

const QUICK_LABELS = ['Self', 'Spouse', 'Parent', 'Other Family Member'];

export const ProfileSwitcher: React.FC<ProfileSwitcherProps> = ({
  isAuthenticated,
  profiles,
  activeProfileId,
  currentProfileName,
  onSwitchProfile,
  onCreateProfile,
  onRenameProfile,
  onDeleteProfile,
  onOpenAuth,
}) => {
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned || busy) return;
    setBusy(true);
    try {
      await onCreateProfile(cleaned);
      setNewName('');
    } finally {
      setBusy(false);
    }
  };

  const handleRenameSubmit = async (id: string) => {
    const cleaned = editDraft.trim();
    if (!cleaned || busy) return;
    setBusy(true);
    try {
      await onRenameProfile(id, cleaned);
      setEditingId(null);
      setEditDraft('');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await onDeleteProfile(id);
      setConfirmDeleteId(null);
    } finally {
      setBusy(false);
    }
  };

  const activeName =
    profiles.find((p) => p.id === activeProfileId)?.name || currentProfileName || 'Primary Profile';

  return (
    <div className="px-3 pb-3 border-b border-slate-100">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white text-left transition-colors cursor-pointer"
        aria-expanded={open}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Users className="w-3.5 h-3.5 text-teal-700 shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500 leading-none">Active Profile</div>
            <div className="text-xs font-semibold text-slate-900 truncate mt-0.5">{activeName}</div>
          </div>
        </div>
        <span className="text-[11px] font-medium text-teal-700 whitespace-nowrap shrink-0">
          {open ? 'Close' : isAuthenticated ? `Manage (${profiles.length})` : 'Guest'}
        </span>
      </button>

      {open && (
        <div className="mt-2 p-2.5 bg-white border border-slate-200 rounded-lg space-y-2.5 text-xs shadow-sm">
          {!isAuthenticated ? (
            <div className="space-y-2 text-slate-600">
              <p className="leading-snug">
                Guest mode keeps one local profile in your browser. Sign in to create and isolate multiple family profiles (Self, Spouse, Parent) in SQLite.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenAuth();
                }}
                className="w-full px-2.5 py-1.5 font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
              >
                Sign In for Multi-Profile
              </button>
            </div>
          ) : (
            <>
              <ul className="space-y-1 max-h-52 overflow-y-auto pr-0.5">
                {profiles.map((prof) => {
                  const isActive = prof.id === activeProfileId;
                  const isEditing = editingId === prof.id;
                  const isConfirmingDelete = confirmDeleteId === prof.id;
                  const canDelete = profiles.length > 1;

                  return (
                    <li
                      key={prof.id}
                      className={`rounded-md border px-2 py-1.5 ${
                        isActive ? 'border-teal-200 bg-teal-50/60' : 'border-slate-100 bg-white'
                      }`}
                    >
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            maxLength={80}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleRenameSubmit(prof.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            aria-label="Edit profile name"
                            className="flex-1 min-w-0 px-2 py-1 text-xs border border-slate-300 rounded bg-white text-slate-900"
                            autoFocus
                          />
                          <button
                            type="button"
                            aria-label="Save profile name"
                            onClick={() => void handleRenameSubmit(prof.id)}
                            disabled={busy}
                            className="p-1 text-teal-700 hover:bg-teal-100 rounded cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Cancel rename"
                            onClick={() => setEditingId(null)}
                            className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : isConfirmingDelete ? (
                        <div className="space-y-1.5">
                          <div className="text-[11px] text-rose-800 font-medium leading-snug">
                            Delete &ldquo;{prof.name}&rdquo; and its chat/advisory history?
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDelete(prof.id)}
                              disabled={busy}
                              className="px-2 py-1 text-[11px] font-medium text-white bg-rose-700 hover:bg-rose-800 rounded cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-[11px] text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (!isActive) onSwitchProfile(prof.id);
                              setOpen(false);
                            }}
                            className="flex-1 min-w-0 text-left flex items-center gap-1.5 cursor-pointer"
                          >
                            <span
                              className={`text-xs truncate ${
                                isActive ? 'font-semibold text-teal-900' : 'text-slate-700 hover:text-slate-900'
                              }`}
                            >
                              {prof.name}
                            </span>
                            {isActive && (
                              <span className="text-[10px] font-medium text-teal-700 shrink-0">Active</span>
                            )}
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              aria-label={`Rename ${prof.name}`}
                              onClick={() => {
                                setEditingId(prof.id);
                                setEditDraft(prof.name);
                                setConfirmDeleteId(null);
                              }}
                              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                aria-label={`Delete ${prof.name}`}
                                onClick={() => {
                                  setConfirmDeleteId(prof.id);
                                  setEditingId(null);
                                }}
                                className="p-1 text-slate-400 hover:text-rose-700 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              <form onSubmit={(e) => void handleCreate(e)} className="pt-2 border-t border-slate-100 space-y-1.5">
                <div className="flex gap-1">
                  <input
                    type="text"
                    maxLength={80}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="New profile (e.g. Spouse)"
                    aria-label="New profile name"
                    className="flex-1 min-w-0 px-2 py-1.5 text-xs border border-slate-200 rounded bg-white text-slate-900 focus:outline-none focus:border-teal-600"
                  />
                  <button
                    type="submit"
                    disabled={busy || !newName.trim()}
                    aria-label="Create profile"
                    className="px-2 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white rounded flex items-center gap-1 text-xs font-medium shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {QUICK_LABELS.map((label) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setNewName(label)}
                      className="px-1.5 py-0.5 text-[10px] text-slate-600 hover:text-teal-800 bg-slate-100 hover:bg-teal-50 rounded cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  );
};
