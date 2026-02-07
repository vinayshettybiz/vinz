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
  
  // Photo task status
  not_started: 'Not Started',
  in_progress: 'In Progress',
  review: 'In Review',
  completed: 'Completed',
  
  // Video task status (Strict Workflow)
  first_draft_sent: 'First Draft Sent',
  awaiting_client_response: 'Awaiting Client',
  correction_in_progress: 'Correction In Progress',
  client_correction_awaiting: 'Client Correction - Awaiting',
  color_grade_in_progress: 'Color Grade In Progress',
  final_submission: 'Final Submission',
  
  // Legacy video statuses (for backward compatibility)
  rough_cut: 'Rough Cut',
  music_lock: 'Music Lock',
  color_grade: 'Color Grade',
  final_export: 'Final Export',
  
  // Album status (New workflow)
  not_assigned: 'Not Assigned',
  awaiting_client_feedback: 'Awaiting Client Feedback',
  changes_in_progress: 'Changes In Progress',
  approved: 'Approved',
  sent_for_printing: 'Sent for Printing',
  received_from_printer: 'Received from Printer',
  delivered: 'Delivered',
  
  // Legacy album statuses
  client_selection_pending: 'Selection Pending',
  designing: 'Designing',
  client_review: 'Client Review',
  changes_requested: 'Changes Requested',
};

// Album statuses in strict order
export const albumStatusOrder = [
  { value: 'not_assigned', label: 'Not Assigned' },
  { value: 'in_progress', label: 'In Progress', slaBehavior: 'starts' },
  { value: 'awaiting_client_feedback', label: 'Awaiting Client Feedback', slaBehavior: 'paused' },
  { value: 'changes_in_progress', label: 'Changes In Progress', slaBehavior: 'resumes' },
  { value: 'approved', label: 'Approved' },
  { value: 'sent_for_printing', label: 'Sent for Printing' },
  { value: 'received_from_printer', label: 'Received from Printer' },
  { value: 'delivered', label: 'Delivered', slaBehavior: 'completed' },
];

// Video task statuses in strict order
export const videoStatusOrder = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_progress', label: 'In Progress', slaBehavior: 'starts' },
  { value: 'first_draft_sent', label: 'First Draft Sent', slaBehavior: 'met' },
  { value: 'awaiting_client_response', label: 'Awaiting Client Response', slaBehavior: 'paused' },
  { value: 'correction_in_progress', label: 'Correction In Progress', slaBehavior: 'resumes' },
  { value: 'client_correction_awaiting', label: 'Client Correction - Awaiting', slaBehavior: 'paused' },
  { value: 'color_grade_in_progress', label: 'Color Grade In Progress', slaBehavior: 'color_sla_3days' },
  { value: 'final_submission', label: 'Final Submission', slaBehavior: 'completed' },
];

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
  { value: 'film', label: 'Full Film' },
  { value: 'highlight', label: 'Highlight Film' },
  { value: 'reel', label: 'Reel' },
  { value: 'teaser', label: 'Teaser/Trailer' },
  { value: 'long_film', label: 'Long Film' }
];

// Photo task types
export const photoTaskTypes = [
  { value: 'traditional_set', label: 'Traditional Set' },
  { value: 'full_set', label: 'Full Set' },
  { value: 'correction_set', label: 'Correction Set' },
  { value: 'extra_set', label: 'Extra Set' },
  { value: 'sample_set', label: 'Sample Set' }
];
