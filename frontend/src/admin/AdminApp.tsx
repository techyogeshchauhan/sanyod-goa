import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminAuthProvider, RequireAdmin } from './AdminAuth';
import { AdminLayout } from './AdminLayout';
import AccessPage from './pages/AccessPage';
import AdminLoginPage from './pages/AdminLoginPage';
import AnnouncementPage from './pages/AnnouncementPage';
import BooksPage from './pages/BooksPage';
import CoursesPage, { CourseVideosPage } from './pages/CoursesPage';
import DashboardPage from './pages/DashboardPage';
import { BookingsPage, EventsPage } from './pages/EventsPages';
import GalleryPage from './pages/GalleryPage';
import { ConsultationsPage, DoctorsPage } from './pages/HealthPages';
import OrdersPage from './pages/OrdersPage';
import PaymentsPage from './pages/PaymentsPage';
import {
  AccountPage,
  ActivityPage,
  AdminsPage,
  MessagesPage,
  NewsletterPage,
  SettingsPage,
  UserDetailPage,
  UsersPage,
} from './pages/PeoplePages';
import PersonalDataPage from './pages/PersonalDataPage';
import { ArticlesPage, TopicsPage } from './pages/TeachingsPages';
import VideosPage from './pages/VideosPage';

/** The admin panel (/admin/*), replacing the PHP admin/ folder. Loaded as its own bundle. */
export default function AdminApp() {
  return (
    <AdminAuthProvider>
      <Routes>
        <Route path="login" element={<AdminLoginPage />} />
        <Route
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="books" element={<BooksPage />} />
          <Route path="courses" element={<CoursesPage />} />
          <Route path="courses/:id/videos" element={<CourseVideosPage />} />
          <Route path="topics" element={<TopicsPage />} />
          <Route path="articles" element={<ArticlesPage />} />
          <Route path="doctors" element={<DoctorsPage />} />
          <Route path="consultations" element={<ConsultationsPage />} />
          <Route path="events" element={<EventsPage />} />
          <Route path="bookings" element={<BookingsPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="users/:id" element={<UserDetailPage />} />
          <Route path="access" element={<AccessPage />} />
          <Route path="announcement" element={<AnnouncementPage />} />
          <Route path="gallery" element={<GalleryPage />} />
          <Route path="videos" element={<VideosPage />} />
          <Route path="messages" element={<MessagesPage />} />
          <Route path="newsletter" element={<NewsletterPage />} />
          <Route path="personal-data" element={<PersonalDataPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="admins" element={<AdminsPage />} />
          <Route path="activity" element={<ActivityPage />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </AdminAuthProvider>
  );
}
