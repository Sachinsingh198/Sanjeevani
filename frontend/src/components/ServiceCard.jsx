import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import ServicePreview from './visuals/ServicePreview'
import './service-card.css'

export default function ServiceCard({to, onClick, preview, title, desc, children}) {
  const Element = to ? Link : 'button'
  return (
    <Element {...(to ? {to} : {type:'button'})} onClick={onClick} className={'service clean-card service-' + preview}>
      {children || <ServicePreview type={preview}/>}
      <span><strong>{title}</strong><span className="service-desc">{desc}</span></span>
      <ArrowUpRight size={20} aria-hidden="true"/>
    </Element>
  )
}
