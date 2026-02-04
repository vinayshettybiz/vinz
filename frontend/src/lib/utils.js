import { clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

// Format date for display
export function formatDate(dateString) {
  if (!dateString) return '-';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

// Calculate days remaining
export function daysRemaining(deadline) {
  if (!deadline) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const deadlineDate = new Date(deadline);
  deadlineDate.setHours(0, 0, 0, 0);
  const diff = Math.ceil((deadlineDate - today) / (1000 * 60 * 60 * 24));
  return diff;
}

// Get SLA status based on deadline
export function getSLAStatus(deadline) {
  const days = daysRemaining(deadline);
  if (days === null) return 'green';
  if (days < 0) return 'red';
  if (days <= 5) return 'yellow';
  return 'green';
}

// Status display names
export const statusLabels = {
  // Client status
  shoot_completed: 'Shoot Completed',
  post_production: 'Post-Production',
  partially_delivered: 'Partially Delivered',
  fully_delivered: 'Fully Delivered',
  closed: 'Closed',
  
  // Photo/Video task status
  not_started: 'Not Started',
  in_progress: 'In Progress',
  review: 'In Review',
  completed: 'Completed',
  
  // Video specific
  rough_cut: 'Rough Cut',
  music_lock: 'Music Lock',
  color_grade: 'Color Grade',
  final_export: 'Final Export',
  
  // Album status
  client_selection_pending: 'Selection Pending',
  designing: 'Designing',
  client_review: 'Client Review',
  changes_requested: 'Changes Requested',
  approved: 'Approved',
  sent_for_printing: 'Sent for Printing',
  received_from_printer: 'Received',
  delivered: 'Delivered',
};

// Role display names
export const roleLabels = {
  admin: 'Admin',
  crm_manager: 'CRM Manager',
  photo_editor: 'Photo Editor',
  video_editor: 'Video Editor',
  album_designer: 'Album Designer',
  accounts: 'Accounts',
};

// Event type options
export const eventTypes = [
  'Wedding',
  'Reception',
  'Wedding + Reception',
  'Multiple Days',
  'Pre-Wedding',
  'Engagement'
];

// Album types
export const albumTypes = [
  'Premium',
  'Coffee Table',
  'Parent Album',
  'Traditional',
  'Magazine Style'
];

// Video types
export const videoTypes = [
  { value: 'film', label: 'Candid Film' },
  { value: 'reel', label: 'Reel' },
  { value: 'teaser', label: 'Teaser' },
  { value: 'long_film', label: 'Long Film' }
];

// Photo task types
export const photoTaskTypes = [
  { value: 'traditional_set', label: 'Traditional Set' },
  { value: 'full_set', label: 'Full Set' },
  { value: 'correction_set', label: 'Correction Set' },
  { value: 'extra_set', label: 'Extra Set' }
];
