import { Route, Routes } from 'react-router';
import { Layout } from './components/layout/Layout';
import About from './pages/About';
import Contacts from './pages/Contacts';
import Delivery from './pages/Delivery';
import Home from './pages/Home';
import Industries from './pages/Industries';
import NotFound from './pages/NotFound';
import ProductDetail from './pages/ProductDetail';
import Products from './pages/Products';
import Quote from './pages/Quote';
import Vacancies from './pages/Vacancies';

/** Site pages, mounted once per language: English unprefixed, Russian under /ru, Uzbek under /uz. */
const pages = (
  <>
    <Route index element={<Home />} />
    <Route path="about" element={<About />} />
    <Route path="products" element={<Products />} />
    <Route path="products/:slug" element={<ProductDetail />} />
    <Route path="delivery" element={<Delivery />} />
    <Route path="industries" element={<Industries />} />
    <Route path="contacts" element={<Contacts />} />
    <Route path="quote" element={<Quote />} />
    <Route path="vacancies" element={<Vacancies />} />
    <Route path="*" element={<NotFound />} />
  </>
);

/** Site paths that are prerendered (one HTML file per language each). */
export const STATIC_PATHS = ['/', '/about', '/products', '/delivery', '/industries', '/contacts', '/quote', '/vacancies'];

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="ru">{pages}</Route>
        <Route path="uz">{pages}</Route>
        <Route path="/">{pages}</Route>
      </Route>
    </Routes>
  );
}
