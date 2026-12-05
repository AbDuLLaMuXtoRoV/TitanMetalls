import type { ArticleSlug } from './news';
import type { IndustrySlug } from './industries';
import type { ProductGroup, ProductSlug } from './products';
import type { ArticleCopy, IndustryCopy, ProductCopy } from './types';

export const en = {
  meta: {
    /** Month names for date formatting. */
    months: [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ],
    /** Tokens: {d} day, {m} month name, {y} year. */
    dateFormat: '{d} {m} {y}',
  },

  seo: {
    suffix: 'TITAN METALLS',
    home: {
      title: 'TITAN METALLS — Steel pipes and metal products in Uzbekistan',
      description:
        'TITAN METALLS supplies steel pipes and metal products to businesses across Uzbekistan. Seven years of experience in the steel pipe market.',
    },
    about: {
      title: 'About Us',
      description:
        'TITAN METALLS is a steel pipe trading and distribution company in Tashkent with seven years of experience in the Uzbek market.',
    },
    products: {
      title: 'Products',
      description:
        'Steel pipes, sheets, coils, fittings and long products for business customers in Uzbekistan. Request specifications and a quote.',
    },
    industries: {
      title: 'Industries',
      description:
        'How steel pipes and metal products support construction, infrastructure, engineering, manufacturing, agriculture and energy.',
    },
    why: {
      title: 'Why Choose Us',
      description:
        'Seven years of market experience, product knowledge and a professional approach to long-term business cooperation.',
    },
    news: {
      title: 'News',
      description: 'Product guides, market notes and updates from TITAN METALLS.',
    },
    contacts: {
      title: 'Contacts',
      description:
        'Contact the TITAN METALLS sales team in Tashkent: phone, Telegram, address and a business inquiry form.',
    },
    notFound: {
      title: 'Page not found',
      description: 'The page you are looking for does not exist.',
    },
  },

  nav: {
    home: 'Home',
    about: 'About Us',
    products: 'Products',
    industries: 'Industries',
    why: 'Why Choose Us',
    news: 'News',
    contacts: 'Contacts',
  },

  common: {
    skipToContent: 'Skip to content',
    menu: 'Menu',
    close: 'Close',
    language: 'Language',
    mainNavigation: 'Main navigation',
    homeLink: 'TITAN METALLS — home',
    scroll: 'Scroll',
    discover: 'Discover more',
    exploreProducts: 'Explore Products',
    contactTeam: 'Contact Us',
    getInTouch: 'Get in Touch',
    requestQuote: 'Request a Quote',
    viewCatalog: 'View full catalog',
    aboutCompany: 'About the company',
    whyChooseUs: 'Why choose us',
    exploreIndustries: 'Explore industries',
    readArticle: 'Read article',
    demo: 'Demo',
    placeholder: 'Placeholder',
    onRequest: 'On request',
    yearsOfExperience: 'Years of experience',
    year: 'Year',
    tashkent: 'Tashkent, Uzbekistan',
    stockFact: 'Warehouse stock in Tashkent',
    deliveryFact: 'Delivery across Uzbekistan',
    typicalProducts: 'Typical products',
    previous: 'Previous',
    next: 'Next',
  },

  company: {
    legalName: 'TITAN-METALLS LLC',
    address: 'Tashkent Ring Road St., 132/4, Zarafshon MFY, Uchtepa district, Tashkent, Uzbekistan',
    landmark: 'Landmark: Isrohat St., Uchtepa district',
    taxId: 'TIN',
    emailPlaceholder: 'email@company.uz',
    hoursPlaceholder: 'Mon–Sat, 9:00–18:00',
  },

  footer: {
    description:
      'Steel pipes and metal products for businesses across Uzbekistan. Seven years of experience in the market.',
    navigation: 'Navigation',
    products: 'Products',
    contacts: 'Contacts',
    follow: 'Follow us',
    telegramChannel: 'Telegram channel',
    telegramSales: 'Sales on Telegram',
    rights: 'All rights reserved.',
    demoNote: 'Demonstration website. Items marked “Demo” are illustrative placeholders.',
    backToTop: 'Back to top',
  },

  cta: {
    title: 'Let’s Build Stronger Business Together.',
    text: 'Looking for reliable steel pipe supply? Our team is ready to discuss your requirements.',
    button: 'Get in Touch',
    orCall: 'Or call the sales team',
  },

  home: {
    hero: {
      kicker: "Steel pipes & metal products",
      titleLine1: "Steel Solutions.",
      titleLine2: "Built on Experience.",
      text: 'Your trusted partner in steel pipe supply in Uzbekistan. Seven years of experience, reliable service and professional solutions for your business.',
    },
    intro: {
      label: 'Company',
      title: 'Seven Years of Experience. One Standard of Reliability.',
      paragraphs: [
        'Since entering the market, TITAN METALLS has focused on supplying steel pipes and metal products to businesses across Uzbekistan. We understand the importance of reliable supply, product selection and long-term business relationships.',
        'Our work rests on a simple principle: every inquiry deserves a clear answer, a suitable product and a commitment that is kept.',
      ],
      scaleCaption: 'Seven years on Uzbekistan’s steel pipe market',
    },
    products: {
      label: 'Products',
      title: 'Steel Products for Every Project.',
      text: 'Pipes, sheets and coils for construction, industry and infrastructure — supplied to business customers across Uzbekistan.',
    },
    why: {
      label: 'Why TITAN METALLS',
      title: 'More Than Steel. A Reliable Business Partner.',
      items: [
        {
          title: 'Seven Years of Experience',
          text: 'Seven years of experience in the steel pipe market in Uzbekistan.',
        },
        {
          title: 'Product Expertise',
          text: 'Understanding different steel pipe categories and business requirements.',
        },
        {
          title: 'Customer-Oriented Approach',
          text: 'Professional communication and attention to customer requirements.',
        },
        {
          title: 'Reliable Cooperation',
          text: 'Building long-term business relationships through responsible service.',
        },
      ],
    },
    industries: {
      label: 'Industries',
      title: 'Supporting Industries That Build the Future.',
      text: 'Steel pipes and metal products are part of almost everything that gets built. We supply the sectors that keep the country growing.',
    },
    approach: {
      label: 'Our approach',
      title: 'Understanding Your Requirements. Delivering the Right Solutions.',
      steps: [
        { title: 'Consultation', text: 'Understanding the customer’s requirements.' },
        { title: 'Product Selection', text: 'Identifying suitable steel products.' },
        { title: 'Commercial Proposal', text: 'Discussing specifications, availability and pricing.' },
        { title: 'Cooperation', text: 'Coordinating the order and delivery arrangements.' },
      ],
    },
    experience: {
      label: 'Experience',
      /** Rendered after the large numeral “7”. */
      statement: ['Years in the', 'Steel Market'],
      text: 'Experience built through continuous work in Uzbekistan’s steel pipe market.',
    },
  },

  about: {
    hero: {
      label: 'About us',
      title: 'Built on Experience. Focused on Reliability.',
      text: 'TITAN METALLS supplies steel pipes and metal products to businesses across Uzbekistan — with seven years of work in the market behind every delivery.',
    },
    overview: {
      label: 'Company overview',
      lead: 'TITAN METALLS is a steel pipe trading and distribution company based in Tashkent.',
      paragraphs: [
        'We supply steel pipes and metal products to business customers in construction, industry and infrastructure. Our role is straightforward: to help companies find the right steel products and to supply them reliably.',
        'As a trading and distribution company, we keep our full attention on the customer’s side of the process — product selection, availability, commercial terms and delivery arrangements.',
      ],
      facts: [
        { label: 'Stock', value: 'Warehouse in Tashkent' },
        { label: 'Delivery', value: 'Across Uzbekistan' },
        { label: 'Terms', value: 'Flexible discounts and forms of payment' },
      ],
    },
    years: {
      label: 'Seven years',
      title: 'Seven Years in Uzbekistan’s Steel Market.',
      paragraphs: [
        'Seven years of continuous work have given us a practical understanding of the market: which products businesses need, how requirements differ from project to project, and why a dependable supplier matters as much as the steel itself.',
        'We do not measure this experience in slogans. We measure it in the ability to answer a technical question quickly, to propose a suitable alternative and to keep an agreement.',
      ],
    },
    values: {
      label: 'Values',
      title: 'What We Stand For.',
      items: [
        { title: 'Reliability', text: 'We do what we agree to do. Clear terms and kept commitments.' },
        { title: 'Expertise', text: 'We know the products we sell and the requirements they have to meet.' },
        { title: 'Clarity', text: 'Straight answers on specifications, availability and pricing.' },
        { title: 'Partnership', text: 'We build relationships meant to last longer than a single order.' },
      ],
    },
    approach: {
      label: 'Business approach',
      title: 'How We Work With Customers.',
    },
    industries: {
      label: 'Industries served',
      title: 'Steel for the Sectors That Build.',
      text: 'Our products are used wherever structures are raised and systems are laid.',
    },
  },

  productsPage: {
    hero: {
      label: 'Catalog',
      title: 'Steel Products.',
      text: 'Steel pipes, sheets, coils and related metal products for business customers. Open a category for details, or send us your specification.',
    },
    filterLabel: 'Product category',
    all: 'All products',
    groups: {
      pipes: 'Pipes',
      flat: 'Sheets & coils',
      long: 'Long products',
      fittings: 'Fittings & valves',
    } satisfies Record<ProductGroup, string>,
    searchLabel: 'Search the catalog',
    searchPlaceholder: 'Search products',
    clearSearch: 'Clear search',
    /** Tokens: {n} shown, {total} all. */
    count: 'Showing {n} of {total}',
    empty: {
      title: 'No products found.',
      text: 'Try a different search term or category — or send us your specification directly.',
      reset: 'Reset filters',
    },
    onRequest: {
      label: 'Supplied to order',
      title: 'Looking for something not listed?',
      text: 'Stainless steel pipes, sheets and steel wire ropes can be supplied to order within short lead times. Tell us what you need.',
    },
  },

  productDetail: {
    breadcrumb: 'Products',
    specs: 'Technical specifications',
    dimensions: 'Available dimensions',
    material: 'Material information',
    applications: 'Typical applications',
    section: 'Section',
    priceListNote:
      'Data according to the TITAN METALLS price list valid from {date}. Please confirm current availability when ordering.',
    demoNote:
      'Fields marked “On request” are editable placeholders. Final technical data is to be confirmed by TITAN METALLS.',
    coldDrawn: 'Cold-drawn',
    hotRolled: 'Hot-rolled',
    sizesUnit: 'Outside diameter × wall thickness, mm',
    /** Token: {n}. */
    sizeCount: '{n} sizes',
    diameterScale: 'Outside diameter range, mm',
    dimensionsOnRequest: 'Dimensions are confirmed for each order.',
    specifyTitle: 'To prepare a proposal, please specify',
    price: 'Price',
    priceOnRequest: 'Price on request',
    priceNote: 'Indicative price. The final price is confirmed in the commercial proposal.',
    order: 'Place an order',
    availability: {
      label: 'Availability',
      in_stock: 'In stock',
      on_order: 'On order',
      on_request: 'On request',
    },
    gallery: 'Product photos',
    inquiry: {
      title: 'Request this product.',
      text: 'Send us the dimensions, steel grade and quantity you need — we will reply with availability and a commercial proposal.',
    },
    more: 'More from the catalog',
    notFound: {
      title: 'Product not found.',
      text: 'This product is not in the catalog. Browse all products or contact us with your specification.',
    },
  },

  products: {
    'round-steel-pipes': {
      name: 'Round Steel Pipes',
      short: 'Seamless cold-drawn and hot-rolled pipes — the core of our range.',
      description: [
        'Round steel pipes are the foundation of the TITAN METALLS range. We supply seamless pipes — cold-drawn in smaller diameters and hot-rolled in larger ones — for pipelines, mechanical engineering and structural use.',
        'The current price list covers outside diameters from 16 to 530 mm in steel grade 20, with stock held at our warehouse in Tashkent. Welded pipes can be discussed on request.',
      ],
      material:
        'Seamless pipes in the current price list are made of carbon structural steel grade 20 — a widely used grade for pipelines and machine parts, valued for its weldability and consistent mechanical properties. Other steel grades can be discussed on request.',
      applications: [
        'Water, gas and process pipelines',
        'Mechanical engineering and machine parts',
        'Heating and utility systems',
        'Load-bearing structures and supports',
      ],
      specs: [
        { label: 'Product type', value: 'Seamless pipes — cold-drawn and hot-rolled' },
        { label: 'Standard', value: 'GOST 8732-78' },
        { label: 'Steel grade', value: '20' },
        { label: 'Outside diameter', value: '16–530 mm' },
        { label: 'Wall thickness', value: '2.5–13 mm' },
        { label: 'Unit of sale', value: 'Tonne' },
        { label: 'Availability', value: 'Warehouse in Tashkent' },
      ],
      specify: ['Outside diameter', 'Wall thickness', 'Length', 'Steel grade', 'Quantity'],
    },
    'square-steel-pipes': {
      name: 'Square Steel Pipes',
      short: 'Square hollow sections for frames, structures and fabrication.',
      description: [
        'Square steel pipes combine high rigidity with low weight, which makes them a standard choice for load-bearing frames, building structures and metal fabrication. Flat faces simplify joining, welding and cladding.',
        'Tell us the section size, wall thickness and length you need — we will confirm suitable options and availability.',
      ],
      material:
        'Square hollow sections are typically produced from carbon and low-alloy structural steels. The steel grade and governing standard are confirmed for each order.',
      applications: [
        'Building frames and steel structures',
        'Canopies, fences and gates',
        'Equipment frames and racking',
        'Furniture and commercial fit-out',
      ],
      specs: [
        { label: 'Product type', value: 'Square hollow section' },
        { label: 'Standard', value: null },
        { label: 'Steel grade', value: null },
        { label: 'Section size', value: null },
        { label: 'Wall thickness', value: null },
        { label: 'Length', value: null },
      ],
      specify: ['Section size (side × side)', 'Wall thickness', 'Length', 'Steel grade', 'Quantity'],
    },
    'rectangular-steel-pipes': {
      name: 'Rectangular Steel Pipes',
      short: 'Rectangular hollow sections for beams, frames and supports.',
      description: [
        'Rectangular steel pipes offer increased bending strength along one axis, which makes them efficient for beams, lintels, purlins and frame elements where loads act in a defined direction.',
        'Send us the section, wall thickness and quantity — we will select a suitable profile for your structure.',
      ],
      material:
        'Rectangular hollow sections are typically produced from carbon and low-alloy structural steels. The steel grade and governing standard are confirmed for each order.',
      applications: [
        'Roof and floor structures',
        'Frames of buildings and pavilions',
        'Agricultural and greenhouse structures',
        'Vehicle bodies and trailers',
      ],
      specs: [
        { label: 'Product type', value: 'Rectangular hollow section' },
        { label: 'Standard', value: null },
        { label: 'Steel grade', value: null },
        { label: 'Section size', value: null },
        { label: 'Wall thickness', value: null },
        { label: 'Length', value: null },
      ],
      specify: ['Section size (height × width)', 'Wall thickness', 'Length', 'Steel grade', 'Quantity'],
    },
    'galvanized-steel-pipes': {
      name: 'Galvanized Steel Pipes',
      short: 'Zinc-coated pipes for corrosion-resistant systems and structures.',
      description: [
        'A zinc coating protects steel from corrosion and significantly extends service life in humid and outdoor environments. Galvanized pipes are used wherever durability matters without additional painting.',
        'Tell us the diameter, wall thickness and operating conditions — we will propose a suitable option.',
      ],
      material:
        'Galvanized pipes are carbon steel pipes with a protective zinc coating. The coating method, steel grade and standard are confirmed for each order.',
      applications: [
        'Water supply and utility lines',
        'Greenhouses and agricultural structures',
        'Fencing and outdoor structures',
        'Engineering systems of buildings',
      ],
      specs: [
        { label: 'Product type', value: 'Zinc-coated steel pipe' },
        { label: 'Standard', value: null },
        { label: 'Steel grade', value: null },
        { label: 'Diameter', value: null },
        { label: 'Wall thickness', value: null },
        { label: 'Coating', value: null },
      ],
      specify: ['Diameter', 'Wall thickness', 'Length', 'Coating requirements', 'Quantity'],
    },
    'hot-rolled-steel-sheets': {
      name: 'Hot-Rolled Steel Sheets',
      short: 'Sheet and plate for structures, fabrication and general engineering.',
      description: [
        'Hot-rolled sheets are produced at high temperature, which makes them an economical material for load-bearing structures, welded assemblies and general fabrication where strength matters more than surface finish.',
        'Let us know the thickness, sheet size and steel grade — we will confirm what can be supplied.',
      ],
      material:
        'Hot-rolled sheet is supplied in carbon and low-alloy structural steels. The steel grade, standard and surface condition are confirmed for each order.',
      applications: [
        'Steel structures and embedded parts',
        'Tanks, vessels and containers',
        'Machinery and equipment bodies',
        'Flooring, platforms and decking',
      ],
      specs: [
        { label: 'Product type', value: 'Hot-rolled sheet and plate' },
        { label: 'Standard', value: null },
        { label: 'Steel grade', value: null },
        { label: 'Thickness', value: null },
        { label: 'Width × length', value: null },
      ],
      specify: ['Thickness', 'Sheet size (width × length)', 'Steel grade', 'Quantity'],
    },
    'cold-rolled-steel-sheets': {
      name: 'Cold-Rolled Steel Sheets',
      short: 'Smooth, precise sheet for forming, stamping and finishing.',
      description: [
        'Cold rolling gives the sheet a smooth surface, tight thickness tolerances and good formability. It is the preferred material for stamped parts, enclosures and products that will be painted or coated.',
        'Share the thickness, sheet size and surface requirements — we will confirm suitable material.',
      ],
      material:
        'Cold-rolled sheet is produced from low-carbon steels with controlled surface quality. The steel grade, standard and surface finish are confirmed for each order.',
      applications: [
        'Stamped and bent parts',
        'Enclosures, cabinets and housings',
        'Appliance and furniture components',
        'Profiles and panels',
      ],
      specs: [
        { label: 'Product type', value: 'Cold-rolled sheet' },
        { label: 'Standard', value: null },
        { label: 'Steel grade', value: null },
        { label: 'Thickness', value: null },
        { label: 'Width × length', value: null },
      ],
      specify: ['Thickness', 'Sheet size (width × length)', 'Surface requirements', 'Quantity'],
    },
    'steel-coils': {
      name: 'Steel Coils',
      short: 'Coiled flat steel for slitting, profiling and continuous processing.',
      description: [
        'Steel in coils is the starting material for roll-forming, slitting and cut-to-length lines. Supply in coils reduces waste and lets manufacturers process steel in exactly the formats they need.',
        'Specify the thickness, strip width and coil weight — we will prepare a proposal.',
      ],
      material:
        'Coils are supplied as hot-rolled, cold-rolled or coated steel, depending on the application. The steel grade, standard and coating are confirmed for each order.',
      applications: [
        'Roll-formed profiles and roofing',
        'Pipe and tube manufacturing',
        'Cut-to-length sheet',
        'Stamping and component production',
      ],
      specs: [
        { label: 'Product type', value: 'Flat steel in coils' },
        { label: 'Standard', value: null },
        { label: 'Steel grade', value: null },
        { label: 'Thickness', value: null },
        { label: 'Strip width', value: null },
        { label: 'Coil weight', value: null },
      ],
      specify: ['Thickness', 'Strip width', 'Coil weight', 'Steel grade and coating', 'Quantity'],
    },
    'fittings-flanges-valves': {
      name: 'Fittings, Flanges & Valves',
      short: 'Steel elbows, flanges and gate valves to complete the pipeline.',
      description: [
        'A pipeline is more than pipe. We supply steel elbows and flanges together with steel and cast-iron gate valves, so that a complete system can be sourced from one supplier.',
        'Send us the nominal diameter, pressure rating and quantity — we will match the fittings to your pipes.',
      ],
      material:
        'Elbows and flanges are supplied in steel; gate valves in steel and cast iron. The material, pressure rating and standard are confirmed for each order.',
      applications: [
        'Changes of direction in pipelines',
        'Flanged connections of pipes and equipment',
        'Shut-off of water, gas and process lines',
        'Repair and maintenance of networks',
      ],
      specs: [
        { label: 'Product range', value: 'Steel elbows · steel flanges · steel and cast-iron gate valves' },
        { label: 'Standard', value: null },
        { label: 'Nominal diameter', value: null },
        { label: 'Pressure rating', value: null },
        { label: 'Material', value: null },
      ],
      specify: ['Product type', 'Nominal diameter', 'Pressure rating', 'Material', 'Quantity'],
    },
    'rebar-wire-rod': {
      name: 'Rebar & Wire Rod',
      short: 'Reinforcing steel and wire rod for concrete and construction.',
      description: [
        'Rebar gives reinforced concrete its tensile strength; wire rod is used for reinforcement, binding and as feedstock for wire and mesh. Both are staple materials on any construction site.',
        'Tell us the diameter, grade and tonnage — we will confirm availability and terms.',
      ],
      material:
        'Rebar and wire rod are produced from carbon and low-alloy steels. The strength class, steel grade and standard are confirmed for each order.',
      applications: [
        'Foundations, slabs and frames',
        'Reinforcing mesh and cages',
        'Masonry reinforcement',
        'Wire and fastener production',
      ],
      specs: [
        { label: 'Product range', value: 'Reinforcing bar · wire rod' },
        { label: 'Standard', value: null },
        { label: 'Strength class', value: null },
        { label: 'Diameter', value: null },
        { label: 'Supply form', value: null },
      ],
      specify: ['Diameter', 'Strength class', 'Supply form (bars or coils)', 'Quantity'],
    },
    'angles-channels': {
      name: 'Angles & Channels',
      short: 'Structural sections for frames, supports and steelwork.',
      description: [
        'Steel angles and channels are the basic elements of structural steelwork — used for frames, bracing, supports and brackets in construction and equipment manufacturing.',
        'Send us the section sizes and lengths — we will confirm what can be supplied.',
      ],
      material:
        'Angles and channels are hot-rolled from carbon structural steels. The steel grade and standard are confirmed for each order.',
      applications: [
        'Building and equipment frames',
        'Bracing, trusses and supports',
        'Racking and platforms',
        'Brackets and embedded parts',
      ],
      specs: [
        { label: 'Product range', value: 'Steel angle · steel channel' },
        { label: 'Standard', value: null },
        { label: 'Steel grade', value: null },
        { label: 'Section size', value: null },
        { label: 'Length', value: null },
      ],
      specify: ['Section type and size', 'Length', 'Steel grade', 'Quantity'],
    },
  } satisfies Record<ProductSlug, ProductCopy> as Record<ProductSlug, ProductCopy>,

  industriesPage: {
    hero: {
      label: 'Industries',
      title: 'Steel for the Industries That Build.',
      text: 'From building frames to pipelines, steel products are the structural basis of modern industry. Here is how they are used across key sectors.',
    },
    disclaimer:
      'Industry descriptions illustrate typical applications of steel products. They do not represent specific projects or partnerships.',
  },

  industries: {
    construction: {
      name: 'Construction',
      lead: 'Frames, reinforcement and engineering systems for buildings of every scale.',
      text: 'Residential, commercial and industrial construction depends on a steady supply of steel: hollow sections for frames, rebar for concrete, pipes for water and heating systems, sheets for decking and embedded parts.',
    },
    infrastructure: {
      name: 'Infrastructure',
      lead: 'Pipes and structural steel for networks, bridges and public utilities.',
      text: 'Water supply, heating networks, road and bridge structures require steel with predictable properties and a long service life. Seamless and galvanized pipes, fittings and valves form the backbone of these systems.',
    },
    engineering: {
      name: 'Industrial Engineering',
      lead: 'Process piping and steel for plants and technical facilities.',
      text: 'Industrial facilities are built around piping: process lines, utilities, supports and platforms. Engineering contractors need exact dimensions, the right steel grade and matching fittings delivered together.',
    },
    manufacturing: {
      name: 'Manufacturing',
      lead: 'Sheet, coil and sections as raw material for production.',
      text: 'Manufacturers turn flat and long steel into finished products — from equipment housings to metal structures. Consistent material quality and reliable replenishment keep production lines running.',
    },
    agriculture: {
      name: 'Agriculture',
      lead: 'Durable steel for greenhouses, irrigation and farm structures.',
      text: 'Greenhouse frames, irrigation lines, storage and livestock facilities work outdoors and in humid conditions. Galvanized pipes and hollow sections provide the durability these structures need.',
    },
    energy: {
      name: 'Energy',
      lead: 'Pipes and fittings for heat, gas and power facilities.',
      text: 'Energy facilities place high demands on pipelines and structural steel. Seamless pipes, flanges and shut-off valves are used in heat supply, gas distribution and the auxiliary systems of power facilities.',
    },
  } satisfies Record<IndustrySlug, IndustryCopy> as Record<IndustrySlug, IndustryCopy>,

  whyPage: {
    hero: {
      label: 'Why choose us',
      title: 'Confidence Is Built Over Years.',
      text: 'Five reasons businesses rely on TITAN METALLS as a supplier of steel pipes and metal products.',
    },
    reasons: [
      {
        title: 'Seven Years of Market Experience',
        text: 'Seven years of continuous work in Uzbekistan’s steel pipe market. We know the products, the pace of the market and what our customers’ projects demand.',
      },
      {
        title: 'Knowledge of Steel Pipe Products',
        text: 'Seamless and welded, round and profiled, black and galvanized — we understand the differences and help you choose what the task actually requires.',
      },
      {
        title: 'Customer-Oriented Communication',
        text: 'A clear answer to every inquiry. We discuss specifications, availability and terms directly, without unnecessary formalities.',
      },
      {
        title: 'Professional Approach',
        text: 'Accurate proposals, agreed terms and coordinated delivery. Every order — large or small — is handled with the same discipline.',
      },
      {
        title: 'Long-Term Business Cooperation',
        text: 'We value lasting cooperation over a single sale. Flexible discounts and payment terms are part of how we build relationships that continue.',
      },
    ],
    practice: {
      label: 'In practice',
      title: 'What This Means for Your Business.',
      items: [
        {
          title: 'Stock in Tashkent',
          text: 'Products from the current price list are held at our warehouse in Tashkent.',
        },
        {
          title: 'Delivery across Uzbekistan',
          text: 'We arrange delivery to customers throughout the country.',
        },
        {
          title: 'Flexible terms',
          text: 'A flexible system of discounts and forms of payment.',
        },
        {
          title: 'Supply to order',
          text: 'Stainless steel pipes, sheets and steel wire ropes can be supplied to order within short lead times.',
        },
      ],
    },
  },

  newsPage: {
    hero: {
      label: 'News & insights',
      title: 'News and Updates.',
      text: 'Product guides, market notes and company updates.',
    },
    demoNotice:
      'Demonstration content. The articles below are sample materials prepared to illustrate the news section; they are not official company announcements.',
    featured: 'Featured',
    latest: 'More articles',
    empty: {
      title: 'No articles yet.',
      text: 'News and buying guides will appear here.',
    },
    categories: {
      guide: 'Guide',
      update: 'Update',
    },
    backToNews: 'All news',
    nextArticle: 'Next article',
    notFound: {
      title: 'Article not found.',
      text: 'This article does not exist or has been moved.',
    },
  },

  articles: {
    'seamless-or-welded-pipes': {
      title: 'Seamless or Welded: How to Choose the Right Steel Pipe',
      excerpt:
        'The two main types of steel pipe differ in how they are made — and in where each performs best. A short guide for buyers.',
      sections: [
        {
          paragraphs: [
            'Every steel pipe is either seamless or welded. The difference lies in the manufacturing method, and it determines pressure resistance, the available size range and cost.',
          ],
        },
        {
          heading: 'Seamless pipes',
          paragraphs: [
            'A seamless pipe is formed from a solid billet and has no longitudinal joint. The uniform wall makes it the usual choice for lines working under pressure, for mechanical engineering and for critical structural parts.',
            'Cold-drawn seamless pipes offer tighter tolerances and a cleaner surface in small diameters; hot-rolled pipes cover larger diameters and heavier walls.',
          ],
        },
        {
          heading: 'Welded pipes',
          paragraphs: [
            'A welded pipe is formed from strip or sheet and joined along a seam. It is efficient to produce, available in a wide range of sizes and well suited to structures, low-pressure lines and general fabrication.',
          ],
        },
        {
          heading: 'How to decide',
          paragraphs: ['Start from the application, not from the price. Three questions usually settle the choice:'],
          list: [
            'What medium and pressure will the pipe work with?',
            'Which standard and steel grade does the project specify?',
            'Is the pipe structural, or part of a pipeline system?',
          ],
        },
      ],
    },
    'hot-rolled-and-cold-rolled-sheet': {
      title: 'Hot-Rolled and Cold-Rolled Sheet: What Is the Difference?',
      excerpt:
        'Both start as the same steel. The rolling temperature changes the surface, the tolerances and the right field of use.',
      sections: [
        {
          paragraphs: [
            'Hot-rolled and cold-rolled sheets are often mentioned together, yet they solve different tasks. Understanding the difference helps avoid paying for properties a project does not need.',
          ],
        },
        {
          heading: 'Hot-rolled sheet',
          paragraphs: [
            'Rolled at high temperature, this sheet has a characteristic scale surface and wider tolerances. It is economical and available in greater thicknesses — the standard material for structures, welded assemblies and heavy fabrication.',
          ],
        },
        {
          heading: 'Cold-rolled sheet',
          paragraphs: [
            'Further rolling at room temperature gives a smooth surface, precise thickness and good formability. Cold-rolled sheet is used for stamping, bending and for products that will be painted or coated.',
          ],
        },
        {
          heading: 'Choosing between them',
          paragraphs: [
            'If the part is load-bearing and will be welded or hidden, hot-rolled sheet is usually sufficient. If the surface is visible or the part is formed with precision, cold-rolled sheet is the better starting point.',
          ],
        },
      ],
    },
    'preparing-a-steel-inquiry': {
      title: 'Five Details That Speed Up Your Steel Inquiry',
      excerpt:
        'A complete inquiry gets an accurate proposal the first time. Here is what a supplier needs to know.',
      sections: [
        {
          paragraphs: [
            'The fastest way to receive an accurate commercial proposal is to send a complete inquiry. Missing details mean extra questions — and lost time on both sides.',
          ],
        },
        {
          heading: 'What to include',
          paragraphs: ['Five points cover almost every request for steel pipes and metal products:'],
          list: [
            'Product type — for example, seamless pipe, square hollow section or sheet.',
            'Dimensions — diameter or section, wall thickness, length.',
            'Standard and steel grade required by the project.',
            'Quantity — in tonnes, metres or pieces.',
            'Delivery location and preferred timing.',
          ],
        },
        {
          heading: 'If you are not sure',
          paragraphs: [
            'It is normal not to have every parameter at hand. Describe the task — what the product is for and the conditions it will work in — and the supplier can suggest suitable options.',
          ],
        },
      ],
    },
    'galvanized-pipes-zinc-coating': {
      title: 'Galvanized Pipes: Where a Zinc Coating Pays Off',
      excerpt:
        'A zinc coating adds cost at the start and saves it over the years. When is galvanized pipe the right choice?',
      sections: [
        {
          paragraphs: [
            'Zinc protects steel in two ways: as a barrier between the metal and its environment, and electrochemically, by corroding in place of the steel beneath it. The result is a pipe that lasts considerably longer outdoors.',
          ],
        },
        {
          heading: 'Where it makes sense',
          paragraphs: ['Galvanized pipe is worth specifying when the structure or system is exposed to moisture:'],
          list: [
            'Greenhouses and agricultural structures.',
            'Outdoor fencing, canopies and supports.',
            'Water supply and utility lines.',
          ],
        },
        {
          heading: 'Where it is not required',
          paragraphs: [
            'For indoor structures, for parts that will be painted, or for lines working at high temperature, black steel pipe is often the more reasonable choice. The right answer depends on operating conditions — a question worth raising with your supplier before ordering.',
          ],
        },
      ],
    },
    'seamless-pipe-range': {
      title: 'Seamless Pipe Range: From 16 to 530 mm',
      excerpt:
        'An overview of the seamless pipe sizes in the price list valid from 14 April 2026.',
      sections: [
        {
          paragraphs: [
            'The TITAN METALLS price list valid from 14 April 2026 covers seamless steel pipes in steel grade 20, listed under GOST 8732-78 and sold per tonne.',
          ],
        },
        {
          heading: 'Cold-drawn pipes',
          paragraphs: [
            'Twenty-four sizes from 16 × 3 mm to 51 × 4 mm cover the small-diameter range used in mechanical engineering and utility systems.',
          ],
        },
        {
          heading: 'Hot-rolled pipes',
          paragraphs: [
            'Forty-five sizes from 57 × 3.5 mm to 530 × 10 mm cover pipeline and structural applications, including heavy-wall positions such as 57 × 13 mm.',
          ],
        },
        {
          heading: 'Availability',
          paragraphs: [
            'Products are held at the warehouse in Tashkent, with delivery across Uzbekistan. The full size table is published on the Round Steel Pipes page; please confirm current availability when ordering.',
          ],
        },
      ],
    },
  } satisfies Record<ArticleSlug, ArticleCopy> as Record<ArticleSlug, ArticleCopy>,

  contactsPage: {
    hero: {
      label: 'Contacts',
      title: 'Let’s Discuss Your Requirements.',
      text: 'Send an inquiry or contact the sales team directly — we will reply with availability and a proposal.',
    },
    details: {
      title: 'Sales office',
      phone: 'Phone',
      telegram: 'Telegram',
      channel: 'Telegram channel',
      address: 'Address',
      email: 'Email',
      hours: 'Working hours',
      legal: 'Legal entity',
    },
    form: {
      title: 'Business inquiry',
      intro: 'Tell us what you need — product, dimensions and quantity.',
      fullName: 'Full name',
      company: 'Company name',
      phone: 'Phone number',
      email: 'Email',
      category: 'Product category',
      categoryPlaceholder: 'Select a category',
      categoryOther: 'Other / not sure',
      message: 'Message',
      messagePlaceholder: 'Product, dimensions, steel grade, quantity, delivery location…',
      optional: 'optional',
      submit: 'Send inquiry',
      sending: 'Sending…',
      privacyNote: 'We use these details only to reply to your request.',
    },
    validation: {
      summary: 'Please correct the highlighted fields.',
      required: 'This field is required.',
      name: 'Please enter your full name.',
      phone: 'Enter a valid phone number, for example +998 90 123 45 67.',
      email: 'Enter a valid email address.',
      category: 'Please select a product category.',
      message: 'Please describe your request (at least 10 characters).',
    },
    success: {
      title: 'Inquiry received.',
      /** Token: {name}. */
      text: 'Thank you, {name}. This is a demo confirmation — on the live website your inquiry would be delivered to the sales team.',
      again: 'Send another inquiry',
    },
    error: {
      title: 'The inquiry could not be sent.',
      text: 'Please check your connection and try again, or contact us by phone.',
      retry: 'Try again',
      tooMany: 'Too many attempts. Please wait a few minutes and try again, or call us.',
    },
    map: {
      label: 'Location',
      placeholder: 'Map placeholder — an interactive map will be embedded here.',
      open: 'Open in Google Maps',
    },
  },

  notFound: {
    code: '404',
    title: 'Page not found.',
    text: 'The page you are looking for does not exist or has been moved.',
    home: 'Back to home',
  },

  selector: {
    view3d: "3D",
    viewDrawing: "Drawing",
    viewLabel: "View",
    dragHint: "Drag to rotate",
    model: "3D model of a {size} mm seamless pipe, in true proportion",
    label: "Pipe selector",
    title: "Pick a size. Know the weight.",
    text: "Every seamless size from our price list, drawn to proportion — with theoretical weight per metre and a tonnes-to-metres converter. Send the size to our sales team in one tap.",
    heroFact: "{n} seamless sizes in the price list",
    drawing: "Cross-section of a {size} mm seamless pipe, drawn to proportion",
    chooseSize: "Choose a size",
    selected: "Selected size",
    outside: "Outside diameter",
    wall: "Wall thickness",
    inside: "Inside diameter",
    weight: "Theoretical weight",
    perTonne: "Length per tonne",
    unitMm: "mm",
    unitKgM: "kg/m",
    unitM: "m",
    unitT: "t",
    quantity: "Quantity",
    quantityHint: "Enter tonnes or metres — we convert the other.",
    inTonnes: "Tonnes",
    inMetres: "Metres",
    telegram: "Request in Telegram",
    inquiry: "Send an inquiry",
    details: "Full specifications",
    note: "Theoretical weight at a steel density of 7.85 g/cm³; actual weight varies within GOST tolerances. Sizes from the price list valid from {date}.",
    standard: "GOST 8732-78 · Steel 20",
    telegramMessage: "Hello! I am interested in seamless steel pipe {size} mm, GOST 8732-78, steel 20.{qty} Please let me know availability and price.",
    inquiryMessage: "Seamless steel pipe {size} mm, GOST 8732-78, steel 20.{qty}",
    qty: " Quantity: {value}.",
    qtyTonnes: "{t} t (≈ {m} m)",
    qtyMetres: "{m} m (≈ {t} t)",
  },

  telegram: {
    ask: "Ask in Telegram",
    productMessage: "Hello! I am interested in {product}. Please let me know availability and price.",
    formButton: "Send via Telegram",
    formMessage: "Hello! My name is {name}, {company}.\nProduct: {category}\n{message}\nPhone: {phone}",
    formNote: "“Send via Telegram” opens a real chat with the TITAN METALLS sales team, with your message ready to send.",
  },
};
